# 柚巴 · Live2D

## 打开方式

- 用 Cubism Editor 5.3 或更高版本打开 `Youba.cmo3` 调整网格和参数。保留原画姿势，局部替换的眼、嘴位于原有头部上方。
- 运行包入口是 `Youba.model3.json`。保持 `textures` 目录、动作和表情文件的相对位置。使用支持 MOC3 v5 的播放器。应用内的「动作」选择 Idle（普通呼吸）、Hit（受击）或 Exhausted（急促喘气）。表情可选 LowHP、LowEnergy、LowMana。
- 项目中的 `dist/柚巴-立绘试演.html` 可单独打开，使用 Canvas 预览 `柚巴-动态立绘.json` 中的立绘，无需安装 Cubism Core。游戏内仅显示三维角色，导入导出时保留立绘附件。

## 参数

| ID | 范围与作用 |
| --- | --- |
| ParamBreath | 0 到 1 走完一次呼吸并带动双臂、手腕、发辫、衣摆和白气。正常周期 3.85 秒，疲劳周期 1.22 秒 |
| ParamHit | 0 到 1 控制受击幅度、闭眼与闪红 |
| ParamLowHP | 0 到 1 显示脸和手臂擦伤、衣料破损、咬牙 |
| ParamLowEnergy | 0 到 1 控制脸红、张嘴、白气和呼吸幅度。播放 Exhausted 加速呼吸 |
| ParamLowMana | 0 到 1 控制舒缓的眉形、眩晕眼神和微张露下齿的嘴型，保留原眼眶，缩小黑眼珠并向内移动 |
| ParamEyeLOpen、ParamEyeROpen | 左右眼开合，0 闭合、1 睁开 |

31 个可独立编辑的贴图网格使用关键帧驱动。颈部与领边跟随躯干，下颌只跟随头部。低魔力时眉头微抬，眨眼和受击不改变当前眉形。发辫与衣摆的滞后摆动烘焙在呼吸动作中。这是当前战斗姿态的分层模型，未制作多角度转头、面捕或独立物理求解。

## 重新导出

模型来源是玩家提供的立绘与三维皮肤、内置生图工具生成的局部表情，以及手工设定的蒙版和关节。使用 [AstraLayering 的 Cubism 导出模块](https://github.com/wu-tian807/AstraLayering/tree/a9f32fe839c3a0754ed4a7d90db9fbb024814577/.agents/skills/live2d-maker/cubism-export) 编码，未运行整套 Krita 自动拆图流程。工具与运行库不包含在模型包中。

开发环境使用 Node 24、Playwright、Edge，另备该版本仓库内的 `wasm-runner.ts` 及同级 `wasm/astra_cubism_wasm.wasm`。在游戏工程目录执行以下命令，最后一个参数改成本地文件路径。

```sh
node tools/youba-live2d.cjs AstraLayering/.agents/skills/live2d-maker/cubism-export/wasm-runner.ts
```

输出位于 `dist/Youba-Live2D`。导出脚本会执行格式预检，回读两份二进制文件并核对网格与参数数量。
