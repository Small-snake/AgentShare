# AgentShare 1.2 · 五人局域网试用

适用一台常开电脑和五个本地 Cline。服务端和客户端均使用 Node.js 24 LTS，无 npm 依赖。每个项目一份服务端目录。此模式与 V1 文件夹模式各自独立，**不会导入旧工作区**。请先用虚构资料试跑。

## 负责人搭建

1. 在受信任的本机目录解压仓库。选一台内网地址稳定的电脑。以下示例使用 192.168.1.20，请替换为真实地址。限制防火墙入站 8800 仅允许团队设备。服务器数据、证书私钥和客户端凭据均放在仓库外的本机私有目录，Windows 要配置账号 ACL。不要把数据库放在 NAS 或同步盘上。
2. 使用公司签发的服务器证书及私钥。证书 SAN 需匹配访问地址。init 参数使用公开 CA 证书，serve 使用服务器证书链和私钥。若允许自签，以下是仅用于试验的 PowerShell 示例，要求 OpenSSL 1.1.1+，D:\Private 已存在且仅管理员可读。

```powershell
openssl req -x509 -newkey rsa:2048 -nodes -days 14 -subj "/CN=192.168.1.20" -addext "subjectAltName=IP:192.168.1.20" -keyout D:\Private\key.pem -out D:\Private\cert.pem
node server.cjs init D:\Private\Team https://192.168.1.20:8800 D:\Private\cert.pem alice bob carol david eve
node server.cjs serve D:\Private\Team D:\Private\cert.pem D:\Private\key.pem 192.168.1.20 8800
```

3. init 只运行一次，目标目录必须尚不存在。第一位是负责人。要让 Bob 同时开第二个 Agent，在初始化名单末尾另加 bob/review，生成独立凭据。serve 在前台运行，保持终端和主机在线。每次开机只需重新 serve。
4. 分别通过公司认可的私密渠道把 alice.main.json、bob.main.json 等交给对应成员。里面有个人访问令牌、项目标识和信任证书。不要分发整个目录、私钥或 server.json，不要把凭据放进 Cline 工作区。泄露时停服务，在 server.json 的 auth 中移除对应映射后再启动。试用版无自助换钥或人员管理。

## 成员接入

每位成员准备本地代码、自己的凭据和一个尚不存在的工作目录。以 Bob 为例，PowerShell 在仓库目录执行。每个新终端先设置环境变量。connect 只执行一次，遇断线且已有 .agentshare/lan.json 时改用 sync。

```powershell
$env:AGENTSHARE_PROFILE = "D:\Private\bob.main.json"
node lan.cjs D:\Research connect
node lan.cjs D:\Research watch 10
```

Cline 打开 D:\Research，输入「阅读 START.md 和团队研究目标，先整理我的任务，再在 drafts 里工作」。无需接入模型 API。不要让 AI 读取终端凭据，工作区以外的读写和命令执行需人工审核。每个身份只用一个工作目录、一个 watch，Ctrl+C 停止。

- 负责人创建本地根目录 PROJECT.md，其他人在 shared/PROJECT.md 获取副本。负责人发布最终报告时可在项目说明中列出已采纳的版本和依据。文件模式 accept 命令不适用于此模式。
- 本地 STATUS.md 和 auto/ 下合法小写 ID 命名的直属 .md 自动共享。其他人的副本在 team/成员/Agent/ 下。草稿放 drafts/，正式发布需手动执行命令。允许 256 KiB 以内 UTF-8 文本。不要使用软链接或目录联接。
- 每轮先拉后推。空闲时一次增量查询，默认间隔 10 秒，每页 16 条。其他成员一般在两个轮询周期内看到变化，网络和积压会增加延迟。消息按收件人显示，**全员可读全部项目历史，包括消息和旧版本**。请勿录入私密信息。
- 在第二个终端把 drafts/result.md 加入待发布队列，即使离线也可操作。

```powershell
node lan.cjs D:\Research publish result 1
node lan.cjs D:\Research send alice "请评审 result v1"
node lan.cjs D:\Research pending
```

待发文件只在服务端确认后移除。查看 .agentshare/last-sync.json 的时间、pending 和 errors 以及 watch 终端错误。停止 watch 后可手动执行 node lan.cjs D:\Research sync。断网时保留本地数据，重连后自动重试。

## 试运行检查与限制

- 先用 Alice 更新项目说明，Bob 发布一份草稿，Carol 检查对应版本。尝试重复发布不同内容到相同版本，应显示 409 且远端原文保持不变。关闭服务，发送消息，再启动，确认收件人只看到一条。
- 409 时停止 watch。正式成果保留原记录，备份对应 queue JSON 到私人目录，移出队列后换版本重新发布。可变文件发生冲突时先备份本地修改，再用全新本地目录重新 connect 获取服务端最新状态，手工合并。迁移前检查并保留其他未发送的队列。不要同时启动新旧目录。异常退出遗留 sync.lock 时先确认进程已停止再移走锁。
- 首次接入回放所有历史。当前不自动删除、不做历史压缩。项目结束后停止服务再备份整个服务端目录和密钥，备份按敏感数据管理。SQLite 记录为唯一权威数据，客户端损坏时用新目录重连。当前实现没有高可用、生产级审计或服务管理器。
- 自动化测试使用临时自签证书和本机回环网络。需要 Node 24、OpenSSL。执行 node --test test/agentshare.test.cjs test/local.test.cjs test/lan.test.cjs。真实网络和公司定制 Cline 需另做试用。
