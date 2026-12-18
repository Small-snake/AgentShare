# 本地优先模式 · V1.1

每位成员把客户端指向自己的本地目录。只有 local.cjs 定时访问共享盘。无后台服务器，无 npm 依赖。工具目录、本地研究目录、共享目录三者分开。推荐五人都使用本地模式。

## 1. 负责人准备共享盘

在可信的本地仓库目录用 PowerShell 执行。已有 V1 工作区可跳过 init。五人使用不同系统账号，按 [权限表](../README.md#2-配置权限) 验证权限。负责人填写共享盘的 shared/PROJECT.md。

```powershell
node agentshare.cjs Z:\Research01 init alice bob carol david eve
```

## 2. 每人只连接一次

先创建本地父目录 D:\Work。以下以 Bob 为例，其他成员替换 bob 和路径。目标本地目录必须尚不存在。共享盘路径可换为 "\\server\share\Research01"。断网时切勿重新初始化。

```powershell
node local.cjs D:\Work\Research01 connect Z:\Research01 bob
node local.cjs D:\Work\Research01 watch 30
```

watch 启动后立即同步，随后每 30 秒一次，间隔可设 5–86400 秒。终端保持运行，Ctrl+C 停止。无需常驻时用 sync 单次同步。一个目录只运行一个 watch。重启时只运行 watch。

打开 Cline，选择 **D:\Work\Research01**。输入「读 START.md，根据团队最新进度安排我的研究，在 drafts 中写草稿」。自定义 Cline 只需支持普通文件读写。无需让模型执行同步命令。

| 本地文件 | 行为 |
| --- | --- |
| drafts/ | 私人草稿，仅 publish 指定的一份会进入队列 |
| STATUS.md | 自动公开。首次连接从服务器带回，此后本地为准 |
| auto/ | 仅自动共享直属、合法 ID 命名的 .md 文件，如 notes.md。子目录和其他扩展名不上传 |
| team/成员/Agent/ | 各成员的状态、自动共享文件和已发布版本的缓存，只读使用 |
| shared/PROJECT.md | 负责人维护的项目说明，只从共享盘拉取 |
| inbox/ | 发给本人的消息缓存。服务器上全组可读，不适合私密消息 |
| .agentshare/ | 本机配置、队列和同步结果。勿共享、勿复制到另一台设备 |

正式成果必须主动发布。自动共享文件适合进度和协作笔记，编辑过程中可能同步到未完成的文本。删除本地文件不会撤回已共享内容。ID 使用小写字母开头的 1–32 位小写字母、数字、短横线和下划线，避开 Windows 保留名。

## 3. 发布、收信和采纳

在另一个终端中把 drafts/result.md 加入队列。命令对当前草稿拍快照，之后继续修改草稿不会影响队列。版本为 1–8 位正整数，无前导零。

```powershell
node local.cjs D:\Work\Research01 publish result 1
node local.cjs D:\Work\Research01 send alice "请评审 result v1"
node local.cjs D:\Work\Research01 pending
```

queued 表示已存到本机。等 watch 同步，或停掉 watch 后手动运行下一条。检查 pending 为 0 且 errors 为空。对方下一轮同步后可见，默认两端合计可能接近 60 秒，另加网络耗时。

```powershell
node local.cjs D:\Work\Research01 sync
```

Alice 阅读 team/bob/main/published/result/v1.md，再核验共享盘并采纳。

```powershell
node agentshare.cjs Z:\Research01 verify bob main result 1
node agentshare.cjs Z:\Research01 accept alice bob main result 1
```

同一成员的第二台设备或并行会话使用独立 Agent，避免争写。

```powershell
node agentshare.cjs Z:\Research01 agent bob review
node local.cjs D:\Work\Review connect Z:\Research01 bob review
node local.cjs D:\Work\Review watch
```

## 4. 同步边界和恢复

- 每轮读取团队名单、Agent 目录、各自的 .local-index.json 和项目说明。按摘要拉取变化的条目，不递归扫描共享盘。清单随发布历史增长。缓存只包含本地模式登记的内容，V1 直接发布的旧成果、旧消息和 deliverables 仍通过 V1 访问。不要在同一个 Agent 上混用两种写入方式。
- 断线时继续在本地工作。watch 将重试，last-sync.json 的时间是最近完成的一轮，检查其中 errors。网络超时可能阻塞同步进程，不阻塞本地编辑。消息按 UUID 去重，同版本相同内容重试安全。
- 冲突时保留队列，不覆盖原版本。停止 watch，按 pending 的 ID 找到 .agentshare/queue/ 下对应 JSON，将它移动到工作区外私人备份。核对 body，另存为草稿，换新版本发布。不要把待发队列放入 auto。
- 本地缓存被误删时，停止 watch，移走 .agentshare/seen.json 后重新 sync。未变化的远端内容平时不重复校验。上游内容损坏时保留旧缓存，先检查共享盘。
- 异常退出后如有 sync.lock，确认该目录没有运行中的进程再移走锁。迁移设备前先清空队列、停止旧设备、备份，再由管理员移走远端对应 Agent 的 .local-owner 后重新连接。旧设备不可同时恢复。标记只防误操作，访问控制依赖系统 ACL。
- 共享盘必须支持独占创建及同卷重命名，不支持各自离线编辑的同步网盘。不要使用软链接或目录联接。仅在可信团队和授权模型环境使用。

## 5. 上线前检查

```powershell
node --test test/agentshare.test.cjs test/local.test.cjs
```

可将 AGENTSHARE_TEST_PARENT 设为真实共享盘的空测试区以检查文件行为。再用两个真实用户测试权限、断网恢复、同版本冲突和消息去重。确认普通成员无法写入他人的目录，且共享盘里没有私人草稿。
