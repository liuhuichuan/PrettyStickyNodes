# 开发顺序与验收

原则：每块先写验收（自动化优先），再实现，再逐项勾选。

## 顺序

| 块 | 主题 | 依赖 |
|---|---|---|
| 1 | 持久化与 AppState | — |
| 2 | 窗口 / 托盘 | 1 |
| 3 | 添加 Task | 1–2 |
| 4 | 编辑 Task | 3 |
| 5 | 完成 + Undo | 3 |
| 6 | 删除 + Undo | 5 |
| 7 | 列表滚动与空状态 | 3 |
| 8 | 多清单（新建/重命名/归档/More） | 3–6 |
| 9 | 拖拽排序 | 3, 7 |
| 10 | 开机自启 | 2 |
| 11 | Note 核心流（NOTE-01～06） | 8 |
| 12 | Note 进阶（预览/未保存确认/删除 Undo） | 11 |
| 13 | Note Markdown 渲染 + 草稿恢复 | 12 |
| 14 | Note 键盘焦点 / IME / 布局余项 | 13 |
| 15 | 窗口置顶（便签始终可见） | 2 |
| 16 | 右键菜单不裁切 | 8, 15 |
| 17 | 项目清单永久删除 + Undo | 8 |

## Block 1 — 持久化

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| PERSIST-01 | 默认状态：schemaVersion=3、唯一 Daily、空 items/notes、launchAtLogin=true | `cargo test` | pass |
| PERSIST-02 | save → load 往返保留事项与 activeListId | `cargo test` | pass |
| PERSIST-03 | 原子写入成功后无残留 `.tmp`；覆盖写入时产生 `.bak` | `cargo test` | pass |
| PERSIST-04 | 损坏 JSON：保留 corrupt 备份，加载默认态，之后可再读 | `cargo test` | pass |
| PERSIST-05 | schemaVersion&lt;3 或缺 notes：升到 3 且 notes 为空数组，不丢 items；写回磁盘 | `cargo test` | pass |

## Block 2 — 窗口 / 托盘

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| TRAY-01 | 启动后显示无边框便签窗（透明圆角壳可见） | 冒烟+目视 | pass（进程窗体可见） |
| TRAY-02 | 点右上角 X / 系统关闭：窗口隐藏，进程仍在 | 冒烟（WM_CLOSE） | pass |
| TRAY-03 | 托盘左键或菜单 `Show note`：窗口重新显示并聚焦 | 手工 | pass |
| TRAY-04 | 托盘 `Exit`：进程结束 | 手工 | pass |
| TRAY-05 | 标题栏可拖动窗口 | 手工 | pass |

## Block 3 — 添加 Task

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| ADD-01 | 点击底部 `+ Add task…` 变为单行输入并自动聚焦 | Vitest | pass |
| ADD-02 | Enter：trim 后非空则追加到当前清单末尾；退出输入态 | Vitest | pass |
| ADD-03 | Enter / 提交时 trim 后为空：不创建，退出输入态 | Vitest | pass |
| ADD-04 | Esc：取消，不创建，恢复 Add 入口 | Vitest | pass |
| ADD-05 | 文本最长 500 Unicode 码点；超长不可提交（保留输入并提示） | Vitest | pass |
| ADD-06 | 添加只写入 `activeListId` 对应清单，不影响其他清单 | Vitest | pass |
| ADD-07 | 添加态不改变标题栏文案与窗口外观 | 手工 | pass |

## Block 4 — 编辑 Task

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| EDIT-01 | 双击事项文本进入原位编辑；完成控件与其他行保持原位 | Vitest | pass |
| EDIT-02 | Enter：trim 后非空则保存新文本并退出编辑 | 单元 | pass |
| EDIT-03 | Esc：恢复原文并退出编辑 | 单元+Vitest | pass |
| EDIT-04 | trim 后为空：恢复原文，不允许存空 | 单元 | pass |
| EDIT-05 | 点击输入框外：非空保存，空则恢复原文 | Vitest | pass |
| EDIT-06 | 仅修改当前清单对应事项，其他清单不变 | 单元 | pass |

## Block 5 — 完成 + Undo

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| DONE-01 | 点击完成控件后进入反馈态（勾选+删除线），约 250ms 后从列表移除 | Vitest | pass |
| DONE-02 | 移除后底部出现 `Task completed` + `Undo`，保留 5 秒后自动消失 | Vitest | pass |
| DONE-03 | 5 秒内点 Undo：恢复原文、原 order、未完成状态 | 单元+Vitest | pass |
| DONE-04 | 超时后 Undo 不可用；再次完成替换撤销槽 | 单元 | pass |
| DONE-05 | 完成只影响当前清单；撤销记录按清单隔离 | 单元 | pass |
| DONE-06 | 完成/撤销后状态立即可持久化（调用方拿到新 AppState） | 单元 | pass |

## Block 6 — 删除 + Undo

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| DEL-01 | 事项聚焦时按 Delete，或右键菜单 Delete：删除未完成事项 | Vitest | pass |
| DEL-02 | 删除后显示 `Task deleted` + `Undo`（5 秒）；与完成共用每清单一个撤销槽 | 单元+Vitest | pass |
| DEL-03 | Undo 恢复原文、原 order；超时不可撤销 | 单元 | pass |
| DEL-04 | 编辑态中删除：先退出编辑再删，不留悬空输入框 | Vitest | pass |
| DEL-05 | 删除不改变其余事项相对顺序；只影响当前清单 | 单元 | pass |

## Block 7 — 列表滚动与空状态

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| SCROLL-01 | 标题栏与底部 Add 固定；仅 `.task-list` 区域可滚动 | Vitest+CSS | pass |
| SCROLL-02 | 超出可视区后列表可滚动，并上报 scrollTop | Vitest | pass |
| SCROLL-03 | 空列表显示明确空状态文案，且 Add 入口仍可见 | Vitest | pass |
| SCROLL-04 | 切换清单时恢复该清单 `scrollOffset`；滚动停止后写回 offset | 单元+Vitest | pass |

## Block 8 — 多清单

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| LIST-A01 | 新建：名称 trim 非空、≤32、活动清单不重名（忽略大小写）；成功创建并切换 | 单元 | pass |
| LIST-A02 | 新建取消/空名不创建；非法名保留输入并报错 | 单元+Vitest | pass |
| LIST-A03 | Daily 不可重命名/归档；项目可重命名 | 单元 | pass |
| LIST-A04 | 归档当前项目后切回 Daily，内容保留；恢复可带回事项 | 单元 | pass |
| LIST-A05 | 标签最多直接展示 3 个且含当前；其余走 More lists | 单元+Vitest | pass |
| LIST-A06 | 新建态标题为 New list，隐藏 Add；创建/取消后恢复 | Vitest | pass |

## Block 9 — 拖拽排序

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| SORT-01 | 悬停显示拖动手柄；从手柄拖动可改 order | Vitest | pass |
| SORT-02 | 释放后按新顺序重编号并写回状态；Esc 取消恢复原顺序 | 单元+Vitest | pass |
| SORT-03 | 首次排序显示提示，Got it 或成功排序后 `firstRunSortHintDismissed=true` | 单元+Vitest | pass |
| SORT-04 | 拖动中不触发编辑/完成/删除；只影响当前清单 | 单元 | pass |

## Block 10 — 开机自启与托盘菜单补全

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| BOOT-01 | 默认 `launchAtLogin=true`；启动时与系统自启状态对齐 | 单元+手工 | pass |
| BOOT-02 | 托盘菜单含 Show note / Launch at login（可勾选）/ Archived lists… / Exit | 手工 | pass |
| BOOT-03 | 切换 Launch at login 立即改系统自启并持久化到 AppState | 手工 | pass |
| BOOT-04 | Archived lists… 显示主窗口并列出可恢复归档清单 | Vitest+手工 | pass |

## 后续块

Block 11 起在本文件续写；未开始不预填细节。

## Block 11 — Note 核心流

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| NOTE-01 | + Add 可选 Task/Note；选择 Note 进入编辑态（标题+正文） | Vitest | pass |
| NOTE-02 | Enter 在正文换行；Ctrl+Enter 或 Save 保存；Esc/Cancel 取消 | Vitest | pass |
| NOTE-03 | 标题<=80、正文<=50,000；全空禁止保存并提示 | 单元+Vitest | pass |
| NOTE-04 | 列表中 Note 摘要标题1行+正文最多2行；点击进入阅读态 | Vitest | pass |
| NOTE-05 | 阅读态 Back 返回列表并保留列表滚动；Edit 进入编辑态 | Vitest | pass |
| NOTE-06 | 保存后写入当前清单 notes（新建置顶）；跨清单不串写 | 单元 | pass |

## Block 12 — Note 进阶

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| NOTE-07 | Preview 反映草稿但不提交；Back to edit 保留输入 | Vitest | pass |
| NOTE-08 | 有未保存修改时 Cancel/Esc 弹出 Save / Discard / Cancel；三选项行为正确 | Vitest | pass |
| NOTE-09 | 编辑脏草稿时切换清单：同样三选项；Save 写回源清单后切换 | Vitest | pass |
| NOTE-10 | 阅读态 Delete → 回列表并显示 Note deleted / Undo（5s）；可恢复原位置 | 单元+Vitest | pass |
| NOTE-11 | 标题 80/81、正文 50k/50k+1 边界；正文缩进与换行保留；超限不静默截断 | 单元 | pass |

## Block 13 — Markdown 与草稿恢复

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| NOTE-12 | 基础 Markdown：标题/粗斜体/列表/引用/行内代码/围栏代码/HTTP(S) 链接 | 单元+Vitest | pass |
| NOTE-13 | 原始 HTML/script 不执行；危险协议不当链接；图片只显示替代文字 | 单元+Vitest | pass |
| NOTE-14 | 代码块局部横滚；长链接在正文内换行，不撑破窗口 | Vitest+CSS | pass |
| NOTE-15 | 编辑停顿 500ms 后写入独立草稿；Save/Discard 后清除 | 单元+Vitest | pass |
| NOTE-16 | 启动有合法草稿时 Resume/Discard；异常归属不写入 Daily；Resume 不覆盖已保存正文直至 Save | 单元+Vitest | pass |

## Block 14 — 键盘焦点 / IME / 布局

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| NOTE-17 | 摘要→阅读→Edit→Preview→Back to edit→Back/Delete 全流程可键盘操作，焦点可见 | Vitest | pass |
| NOTE-18 | Back to list 后焦点回到原 Note 摘要行 | Vitest | pass |
| NOTE-19 | 阅读/编辑态操作条与标题固定可见；正文区 `min-height:0` 可伸缩不裁切操作 | Vitest+CSS | pass |
| NOTE-20 | IME 候选确认（isComposing / keyCode 229）不触发 Ctrl+Enter 保存 | Vitest | pass |
| NOTE-21 | schemaVersion=2 缺 notes 升级到 3（幂等）— 复用 PERSIST-05 | cargo test | pass |

## Block 15 — 窗口置顶

需求摘要：便签作为标签式工具，可见时必须置顶；点击其他位置不应被普通窗口盖住。

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| PIN-01 | 主窗口配置 `alwaysOnTop=true`（启动即置顶） | 配置断言 | pass |
| PIN-02 | `show_main_window`（托盘显示）再次确保 `set_always_on_top(true)` | Rust 单元/代码断言 | pass |
| PIN-03 | 隐藏到托盘不结束进程；再次显示后仍置顶可用 | 冒烟+手工 | pending |
| PIN-04 | 置顶开启时标题栏仍可拖动移动窗口；关闭按钮不触发拖动 | 冒烟+手工 | pending |

## Block 16 — 右键菜单不裁切

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| MENU-01 | 菜单坐标在窗口右/下边缘时被钳制，完整落在视口内 | 单元 | pass |
| MENU-02 | 右侧清单标签 Rename/Archive 菜单完整可见，不被窗口裁切 | Vitest | pass |

## Block 17 — 项目清单永久删除

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| LIST-DEL-01 | 项目清单可 Delete；Daily 禁止删除 | 单元 | pass |
| LIST-DEL-02 | 删除带走该清单全部 Task/Note；若删当前清单则切回 Daily | 单元 | pass |
| LIST-DEL-03 | 删除后 5 秒内 Undo 可恢复清单、内容与插入位置 | 单元+Vitest | pass |
| LIST-DEL-04 | 归档面板也可永久删除；标签右键含 Delete | Vitest | pass |

## Block 18 — 左右贴边清单条

需求摘要：置顶便签有时挡工作。拖到屏幕左/右缘松手后，主窗口收起，在该侧贴边显示当前未归档清单标签；点击某标签切到该清单并展开主窗口。先不做上/下贴边。

| ID | 验收项 | 方式 | 状态 |
|---|---|---|---|
| DOCK-01 | 拖到屏幕**左缘或右缘**松手进入贴边：主窗口收起，该侧出现未归档清单标签条（含 Daily） | 单元+冒烟 | pass（边缘检测单测；几何收起需冒烟） |
| DOCK-02 | 贴边标签条竖排显示**全部**未归档 list（含 Daily）；当前 `activeListId` 可区分；过长名截断+title；条高度按标签数适配 | Vitest/目视 | pass |
| DOCK-03 | 点击贴边某一标签：切换到该清单，主窗口在贴边侧附近展开并保持置顶 | 单元+冒烟 | pass（点击展开 Vitest；置顶沿用 PIN） |
| DOCK-04 | 点标签展开后为自由窗口；再次拖到左/右缘可重新贴边；拖离边缘保持自由位置 | 冒烟 | pending |
| DOCK-05 | 持久化贴边状态（是否贴边、左/右）与 `activeListId`；下次启动按上次贴边恢复 | 单元 | pass |
| DOCK-06 | 贴边态仍可用托盘 Show/Hide；Hide 不丢贴边记忆；Show 若处于贴边则仍显示标签条 | 冒烟 | pending |
| DOCK-07 | 上/下缘不触发贴边；仅左/右 | 单元 | pass |

