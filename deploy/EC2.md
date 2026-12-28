# OurWorld2 部署与更新

**已经装好本站？** 直接看 [日常更新和重启](#6-日常更新和重启)。上传文件不会自动生效，由你决定何时重启。

目标站点为 **https://ourworld2.atapcb.com**。以下步骤假设一台 Linux EC2 已经运行 Nginx，由它直接接收 80 和 443 端口的请求，服务由 systemd 管理。若 HTTPS 在负载均衡器或 CDN 终止，应先在对应入口配置证书和转发规则，跳过这里的本机签证书步骤。

新站使用独立的 `ourworld2.service`、`127.0.0.1:8787`、`/srv/ourworld2/current`、`/etc/ourworld2` 和 `/var/lib/ourworld2`。旧站的服务、密钥、数据库、证书和 Nginx 配置都保留。第 1 至 5 节只供首次部署使用，**任一步报错请先停止，解决后再继续**。

## 1. 核对域名和 Google 客户端

- 在 `atapcb.com` 下，`ourworld2` 的 A 记录应指向当前实例的公网 IPv4。检查现有 IPv6 记录也指向同一站点。安全组向玩家开放 TCP 80、443，SSH 限制在管理来源，8787 仅本机访问。服务器需能通过 HTTPS 访问 Google 和 npm。
- 在 [Google Auth Platform](https://console.cloud.google.com/auth/clients) 选择 **Web 应用**，将下面完整地址填入「已获授权的重定向 URI」，保存。JavaScript 来源可填 `https://ourworld2.atapcb.com`。按控制台提示完成品牌、受众和测试用户设置。
- 如果与旧站共用客户端，保留旧站的重定向地址。独立应用建议分别管理生产客户端和密钥。下面要用登记该回调的同一个客户端的 ID 和密钥。

```text
https://ourworld2.atapcb.com/api/auth/google/callback
```

## 2. 上传和预检

在项目根目录用 PowerShell 执行 `npm.cmd run package:ec2`。已有安装包可跳过构建。首次手动上传 `dist/ow2` 和 `dist/OurWorld2-EC2.zip` 至 `/home/ec2-user/`。保留原文件名和脚本的 LF 换行。已上传首版 ZIP 时只需补传 `ow2`。

以下命令都在 EC2 的同一 Bash 终端逐段执行。需要 Node.js 22.15 或更新版本（建议 Node 24）、npm、unzip、Nginx 和 Certbot。若原站已在 `/opt/ourworld-node24/bin` 安装 Node，可直接复用该运行时。

```bash
cd "$HOME"
if [ -x /opt/ourworld-node24/bin/node ]; then export PATH="/opt/ourworld-node24/bin:$PATH"; fi
node -v
npm -v
unzip -v | head -n 1
sudo certbot --version
sudo nginx -t
sudo ss -lnt 'sport = :8787'
sudo nginx -T 2>/dev/null | grep -F 'ourworld2.atapcb.com'
```

确认 8787 空闲、Nginx 在 http 块内加载 `/etc/nginx/conf.d/*.conf`，且没有旧的同名站点。最后一条命令没有匹配项是正常的。若端口被占用，需同步调整环境文件的 PORT、代理配置的 proxy_pass 和 ow2 的 liveURL。已有同名站点或同名目录时先备份、核对现有配置，避免覆盖。

```bash
bash ~/ow2 prepare
```

工具会校验并解压包、安装依赖、使用临时数据试启动。Node 22 和 24 可能显示 SQLite 实验性功能提示。**复制输出末尾以 `stage=` 开头的整行，在同一终端执行**，进入解压目录并设置第 4 节所需的变量。确认 Node 的绝对路径可由系统服务用户执行，不能位于受 ProtectHome 限制的用户家目录。

## 3. 先签发子域名证书

`deploy/http-only.conf` 只用于验证新域名。已有覆盖该域名的有效证书时可略过签发，先把 `deploy/ourworld2.conf` 里的两条证书路径调整为实际路径。

```bash
sudo install -d -m 0755 /var/www/ourworld2-acme/.well-known/acme-challenge
sudo install -m 0644 deploy/http-only.conf /etc/nginx/conf.d/ourworld2.conf
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/ourworld2-acme \
  --cert-name ourworld2.atapcb.com -d ourworld2.atapcb.com \
  --deploy-hook 'nginx -t && systemctl reload nginx'
sudo certbot certificates --cert-name ourworld2.atapcb.com
```

按 Certbot 提示填写联系邮箱并确认条款。核对 `/etc/letsencrypt/live/ourworld2.atapcb.com/` 下有 `fullchain.pem` 和 `privkey.pem`。如果验证失败，先检查 DNS、80 端口、Nginx 是否加载新配置及 ACME 路径是否被上游拦截。此时尚未切换 HTTPS，新域名在 443 上仍可能收到其他站点的证书。

## 4. 安装程序并填写密钥

在解压目录执行。专用系统用户仅需写数据目录。下面第一次生成独立的随机 AUTH_SECRET，命令不会输出它。若已经有环境文件则停止，保留其 AUTH_SECRET。

```bash
sudo useradd --system --user-group --no-create-home --shell /sbin/nologin ourworld2
sudo install -d -o root -g ourworld2 -m 0750 /srv/ourworld2/current
sudo cp -R index.html auth.cjs server.cjs package.json package-lock.json node_modules /srv/ourworld2/current/
sudo chown -R root:ourworld2 /srv/ourworld2/current
sudo chmod -R u=rwX,g=rX,o= /srv/ourworld2/current
sudo install -d -m 0700 /etc/ourworld2
sudo "$node_bin" -e "const fs=require('node:fs'); const s=fs.readFileSync('deploy/ourworld2.env.example','utf8'); fs.writeFileSync('/etc/ourworld2/ourworld2.env',s.replace('AUTH_SECRET=', 'AUTH_SECRET='+require('node:crypto').randomBytes(32).toString('hex')),{flag:'wx',mode:0o600})"
sudoedit /etc/ourworld2/ourworld2.env
```

填入 `GOOGLE_CLIENT_ID=` 和 `GOOGLE_CLIENT_SECRET=` 两行，保留预填的 `AUTH_ORIGIN=https://ourworld2.atapcb.com`。不要把真实环境文件、私钥或客户端 JSON 打包、提交或发到聊天里。模板中 `REQUIRE_GOOGLE=1` 表示联机前须登录，单人游戏可直接玩。改为 0 可允许游客联机。只有本机 Nginx 覆盖 X-Real-IP 且后端仅监听回环时才使用 `TRUST_LOCAL_NGINX=1`。

```bash
sed "s|^ExecStart=.*|ExecStart=$node_bin server.cjs|" deploy/ourworld2.service > "$stage/ourworld2.service"
sudo systemd-analyze verify "$stage/ourworld2.service"
sudo install -m 0644 "$stage/ourworld2.service" /etc/systemd/system/ourworld2.service
sudo systemctl daemon-reload
sudo systemctl enable --now ourworld2.service
sudo systemctl status ourworld2.service --no-pager
curl -fsS -H 'Host: ourworld2.atapcb.com' http://127.0.0.1:8787/api/auth/session
```

本机检查应显示 `"google":true` 和 `"account":null`。如果没有启动，查看 `sudo journalctl -u ourworld2.service -n 40 --no-pager`。更改环境文件后执行 `sudo systemctl restart ourworld2`。

## 5. 启用 HTTPS、验证登录和续期

```bash
sudo install -m 0644 deploy/ourworld2.conf /etc/nginx/conf.d/ourworld2.conf
sudo nginx -t && sudo systemctl reload nginx
curl -I http://ourworld2.atapcb.com/
curl -I https://ourworld2.atapcb.com/
curl -fsS https://ourworld2.atapcb.com/api/auth/session
sudo certbot renew --cert-name ourworld2.atapcb.com --dry-run
systemctl list-timers --all | grep -i certbot
```

HTTP 应跳至 HTTPS，HTTPS 首页返回 200。若未找到续期定时器，检查系统计划任务，按本机 Certbot 安装方式启用自动续期。验证新证书后也打开旧站，确认访问正常。

在 [新站](https://ourworld2.atapcb.com/) 按 **N → 使用 Google 账号登录**。完成授权后应回到联机面板，看到脱敏邮箱和 7 位好友码。改名、刷新、退出、用同一账号重新登录，确认昵称和好友码保持不变。再试取消授权和另一个账号。只有真实授权成功才能验证 Google 凭据。若出现 `redirect_uri_mismatch`，检查第 1 步的完整路径及所选客户端。若登录后一直等待连接，检查代理对 `/net/connect` 的流式响应和 Cookie 转发，保留包内配置的 `proxy_buffering off`。

## 双人联机与服务器迁移

本次更新沿用现有的 HTTPS、事件流和 POST 路径。发布新版后，双方都要刷新页面。岛主按 N 在拜访申请上方选定联机方式。默认的 P2P 模式通过浏览器直接收发游戏数据。若网络限制了直连，退出后可重新申请，由岛主手动选「服务器中转」。

直连使用 STUN 查询公网映射，默认联系 `stun:stun.cloudflare.com:3478` 和 `stun:stun.l.google.com:19302`。这些服务会看到查询来源的 IP。可在服务端环境变量 `P2P_STUN_URLS` 中填写用逗号分隔的自有 STUN 地址，修改后重启生效。设为空值即可关闭外部地址查询，这会降低跨网直连成功率。直连房间不使用 TURN，也不会把游戏数据改发给中转服务器。

更换服务器时，联机服务跟随网页域名。保留域名并迁移服务数据、环境配置及 HTTPS 入口即可继续使用两种模式，无需修改客户端地址。迁移前先让玩家正常撤离。若同时更换域名，请更新登录回调和站点配置，并提前导出游客存档，浏览器不会跨域迁移本地数据。

## 6. 日常更新和重启

只需将 `dist/ow2` 上传一次到 `/home/ec2-user/ow2`。在本地项目目录运行 `npm.cmd run package:ec2` 生成新包。拿到现成的新包时跳过构建。

1. 手动上传 **OurWorld2-EC2.zip** 到 `/home/ec2-user/`，覆盖旧 ZIP。新包内含运行文件的 SHA-256 清单，无需再上传旁边的 `.sha256` 文件。只使用来源可信的包，包内清单用于检查完整性。上传期间旧版本照常运行。
2. 确认上传完成，通知玩家结束联机。以 ec2-user 身份运行下面一条命令，等待出现「OurWorld2 已更新」。

```bash
bash ~/ow2 update
```

工具先检查现有服务、HTTPS 和新包，安装依赖并试运行。通过后才停止 `ourworld2.service`，备份并切换程序，启动后验证登录接口和新版首页。**不用再单独重启**。如果切换后验证失败，工具会尝试恢复上版程序并启动。为保留新写入，数据和密钥不会自动还原。

| 其他操作 | 在 EC2 运行 |
| --- | --- |
| 只预检新包和已安装站点，不停服 | `bash ~/ow2 check` |
| 只重启现有版本，不读取 ZIP | `bash ~/ow2 restart` |
| 查看服务状态 | `sudo systemctl status ourworld2 --no-pager` |
| 查看最近日志 | `sudo journalctl -u ourworld2 -n 40 --no-pager` |

备份放在 `/srv/ourworld2/backups/` 下，包含上版程序、环境文件和服务数据，需限制访问并定期检查可用磁盘空间。每次更新会保留一份备份。更新只适用于现有布局和数据兼容的版本。涉及数据库迁移、Nginx、证书或服务单元的变更需按版本说明另外处理。更新不会改写这些配置。

- 以单个 Node 进程运行，避免多个进程同时写好友记录。待处理的授权、房间和连接保存在内存里。重启前通知玩家结束联机，重启后未完成的授权需要重新发起。
- 保留原 AUTH_SECRET、accounts.sqlite 和 users.json。账号岛屿、任务和导入角色（含立绘）存放在 accounts.sqlite，升级后首次启动会自动建表。角色按 128 KiB 分段上传，兼容现有 160 KiB 请求限制。游客存档仍在浏览器，切换域名前通过 Esc → 设置与存档导出、导入。
- 战斗和游戏规则仍由浏览器处理。公开大规模运营前需单独评估容量与游戏规则校验。

参考 [Google 回调规则](https://developers.google.com/identity/protocols/oauth2/web-server#uri-validation)、[EC2 域名解析](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-to-ec2-instance.html)、[Certbot Webroot 和自动续期](https://eff-certbot.readthedocs.io/en/stable/using.html#webroot)、[Nginx 代理](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)。
