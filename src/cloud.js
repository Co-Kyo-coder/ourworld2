// The login cookie selects the island. The account header prevents an older tab
// from saving its island into a newly signed-in account.
window.Cloud = (() => {
  'use strict';
  const chunkSize = 128 * 1024;
  const encoder = new TextEncoder();
  async function request(account, route, json, closing) {
    const bytes = json && encoder.encode(json);
    const headers = {'X-Account':account};
    if (bytes) headers['Content-Type'] = 'application/json';
    if (bytes?.length > chunkSize) headers['X-Upload'] = crypto.randomUUID();
    let result;
    for (let i = 0; i < (bytes?.length || 1); i += chunkSize) {
      if (headers['X-Upload']) {
        headers['X-Offset'] = String(i);
        headers['X-More'] = i + chunkSize < bytes.length ? '1' : '0';
      }
      const res = await fetch('/api/auth/' + route, {
        method:bytes ? 'POST' : 'GET', headers, cache:'no-store',
        body:bytes?.subarray(i, i + chunkSize), signal:AbortSignal.timeout(20000),
        keepalive:!!closing && bytes?.length < 60000
      });
      if (!res.ok) throw Object.assign(Error('云存档请求失败'), {status:res.status});
      result = await res.json();
    }
    return result;
  }

  async function open(account) {
    const api = (route, json, closing) => request(account.id, route, json, closing);
    let {revision, island} = await api('save');
    if (!Number.isSafeInteger(revision) || revision < 0 || !!revision !== !!island) throw Error('存档版本无效');
    const ids = new WeakMap();
    if (island) {
      const load=id=>api('character?id='+encodeURIComponent(id));
      const refs=island.appearances;
      island.appearances=Object.fromEntries(await Promise.all(Object.entries(refs).map(async ([k,id])=>[k,await load(id)])));
      island = Game.decode(island, true);
      for(const [k,m] of Object.entries(island.appearances))ids.set(m,refs[k]);
    }

    // Only one in-flight commit. A later change replaces the queued snapshot,
    // never an unacknowledged write (the same revision can safely be retried).
    let current, pending, running, retry, blocked = false;
    const store = {island, save, flush, replace, stop, message:'已与服务器同步', onStatus:()=>{}};
    function status(message, problem = false, saving = false) {
      if (message === store.message) return;
      store.message = message;
      store.onStatus(message,problem,saving);
    }
    function stop() {
      blocked = true;
      clearTimeout(retry);
      status('账号或存档已变更，已停止保存。请导出备份后刷新。',true);
    }
    function serialize(island, models) {
      const refs = Object.fromEntries(models.map(([key,skin]) => [key,ids.get(skin)]));
      island.appearances = refs;
      return {refs, revision, json:JSON.stringify({revision,island})};
    }
    // Capture mutable game state at save time, before a pending upload can yield.
    // Most writes already have all model IDs and can send this exact JSON.
    function capture(data, closing = false) {
      const {appearances, ...island} = data;
      const models = Object.entries(appearances || {});
      return {models, closing, ...serialize(island, models)};
    }
    async function commit(snapshot) {
      const {models, refs, closing} = snapshot;
      for (const [,skin] of models) {
        if (!ids.has(skin)) {
          if (skin.portraitId) throw Error('角色附件缺失');
          ids.set(skin, (await api('character',JSON.stringify(skin))).id);
        }
      }
      if (blocked) throw Object.assign(Error('已停止保存'),{status:409});
      // Only queued writes or newly uploaded models need a refreshed envelope.
      if (snapshot.revision !== revision || models.some(([key,skin]) => refs[key] !== ids.get(skin))) {
        Object.assign(snapshot, serialize(JSON.parse(snapshot.json).island, models));
      }
      const result = await api('save',snapshot.json,closing);
      revision = result.revision;
    }
    // An explicit restore must never retry in the background after the player
    // resumes their old island. A lost response is resolved by the revision check.
    async function replace(snapshot) {
      if (!await flush()) return false;
      try {
        await commit(capture(snapshot));
        return true;
      } catch {
        stop();
        return false;
      }
    }
    async function drain() {
      try {
        while (!blocked && (current || pending)) {
          if (!current) { current = pending; pending = null; }
          await commit(current);
          current = null;
        }
        if (blocked) return false;
        status('已与服务器同步');
        return true;
      } catch (err) {
        if (blocked || [400,401,403,409].includes(err.status)) {
          stop();
          return false;
        }
        if (err.status === 422) {
          for (const [,skin] of current.models) ids.delete(skin);
        }
        status(err.status === 413 ? '云存档空间不足，请导出备份' : '尚未同步到服务器，正在重试',true);
        retry = setTimeout(flush,5000);
        return false;
      } finally { running = null; }
    }
    function flush() {
      clearTimeout(retry);
      retry = null;
      if (blocked) return Promise.resolve(false);
      if (!running && (current || pending)) running = drain();
      return running || Promise.resolve(true);
    }
    function save(data,closing = false) {
      if (blocked) return false;
      pending = capture(data, closing);
      if (!retry || closing) {
        status('正在保存到服务器…',false,true);
        flush();
      }
    }
    return store;
  }
  return {open};
})();
