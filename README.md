# 开平碉楼 · Three.js

穹顶望亭 · 四角角亭 · 挑台敞廊 —— 在浏览器里实时渲染的开平碉楼。

![开平碉楼 · 黄昏](screenshots/hero.jpg)

**在线观看：<https://liangdabiao.github.io/diaolou-threejs/>**

整个页面是一个离线可用的单文件 `index.html`（Three.js 已内嵌），双击就能打开。
碉楼按真实尺度建模，所有几何都由代码生成，没有外部模型和贴图文件。

## 画面

| 挑台敞廊 | 穹顶 |
| :--: | :--: |
| ![挑台敞廊](screenshots/arcade.jpg) | ![穹顶](screenshots/dome.jpg) |
| **入口** | **夜晚** |
| ![入口](screenshots/door.jpg) | ![夜晚](screenshots/night.jpg) |

## 模型里有什么

- **楼身**：五层，顶高 35.4 米。72 樘拱券窗（花岗岩窗框、绿色窗扇、铁栅）、28 个 T 形射击孔、铁板大门、每层腰线、四角隅石。
- **挑台敞廊**：12 根圆柱、每侧三道拱券、40 个挑梁、196 根栏杆柱、齿饰和浮雕饰带。
- **女儿墙**：板面与圆形灰塑饰章。
- **顶部**：四角角亭（各带小穹顶和射击孔）、带肋穹顶、鼓座壁龛、采光亭。
- **室内**：楼板和一座双跑楼梯，拖动剖切才能看到。
- **环境**：前庭石板铺地、台阶、荷塘、榕树、竹丛、三座青砖民居、路灯、院墙、远景树线。

整个场景约 36.9 万个三角面，合并成 43 次绘制。

## 操作

- 左键拖动旋转，滚轮缩放，右键平移。
- 底部控制条可以切换 7 个视角（全景、正面、挑台、穹顶、入口、仰视、鸟瞰）和 4 种光线（清晨、正午、黄昏、夜晚），还有标注、自动旋转和剖切滑杆。

地址栏参数可以直达某个状态，例如
`https://liangdabiao.github.io/diaolou-threejs/?view=dome&light=night&labels=1`

| 参数 | 取值 |
| :-- | :-- |
| `view` | `hero` 全景 · `front` 正面 · `arcade` 挑台 · `dome` 穹顶 · `door` 入口 · `worm` 仰视 · `top` 鸟瞰 |
| `light` | `dawn` 清晨 · `noon` 正午 · `dusk` 黄昏 · `night` 夜晚 |
| `labels` | `1` 显示标注 |
| `spin` | `1` 自动旋转 |
| `cut` | `0` 到 `100`，剖切高度 |
| `ao` | `0` 关闭环境光遮蔽 |
| `lego` | 「对比积木版」窗格里要显示的页面地址；不指向一个存在的页面，窗格是空的 |

## 本地打开与重新构建

- **打开**：双击 `index.html`，不需要联网，也不需要安装任何东西。
- **重新构建**：修改 `src/` 里的源码后运行 `node build.mjs`，它会重新生成 `index.html`。构建本身不需要安装依赖。

| 路径 | 内容 |
| :-- | :-- |
| `index.html` | 构建产物，也就是发布的页面 |
| `src/tower.js` | 碉楼主体 |
| `src/site.js` | 环境：地面、水塘、植物、民居 |
| `src/lib.js` | 几何工具：开洞的墙、拱券轮廓、放样 |
| `src/textures.js` · `src/materials.js` | 程序生成的贴图和材质 |
| `src/sky.js` | 天空着色器和四套光照 |
| `src/main.js` | 渲染器、相机、后期处理、界面 |
| `src/page.html` | 页面外壳和样式 |
| `build.mjs` | 构建 |
| `vendor.mjs` | 更新内嵌的 Three.js：`node vendor.mjs <node_modules/three 的路径>` |
| `vendor/` | 内嵌用的 Three.js r170 |
| `tools/shot.mjs` | 无头浏览器截图，用来检查改动，需要自行安装 playwright |

## 许可

页面内嵌的 [Three.js](https://threejs.org/) 以 MIT 许可发布，版权归 Three.js Authors 所有，许可见 `vendor/LICENSE.three.js.txt`。
碉楼模型和页面代码由 liangdabiao 制作。
