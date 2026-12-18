# AgentShare

**V1.3 · 多人 AI 研究工作区**

### Windows 用户从这里开始

打开 [Actions](https://github.com/Small-snake/AgentShare/actions/workflows/test.yml)，登录 GitHub 后选择最新成功的 main 构建，在 Artifacts 下载 **AgentShare-Windows-x64**，解压后双击 **Start.cmd**。负责人选 1 建组，其他成员导入各自的邀请，下次回车继续。

[详细操作说明与故障处理](docs/quick.md) · Windows 便携包带 Node.js，GitHub Code 下载的源码包不带运行环境。

### 手动部署

**局域网允许常驻服务时**，请使用 [五人局域网接入指南](docs/lan.md)。需要 Node.js 24，使用 HTTPS 和服务端本地 SQLite。每人保留自己的 Cline、模型和草稿。两种模式数据独立，请选一种使用。

仅提供共享盘时，从 [本地优先模式指南](docs/local.md) 开始。每人用 Cline 打开本地目录，自动同步进度与指定笔记，主动发布成果。断网时发布和消息留在本地队列。以下为兼容的 V1 直接共享模式，首次使用两种模式均需先初始化一次共享盘并配置系统权限。

用文件夹组织多人 AI 研究。成员各自运行客户端，工作区只存普通 Markdown 和 JSON。无常驻服务，无 npm 依赖。适用于本地目录和支持独占创建目录的 SMB / NAS 共享。暂不支持离线同步盘的并发发布。

## 1. 启动

每台机器安装 Node.js 18 或更新版本，推荐使用受支持的 LTS。把 agentshare.cjs 放在受信任的本地目录。在该目录打开 PowerShell。下面用 Z: 代表已挂载的共享盘，Linux 和 macOS 可替换为挂载路径。

```powershell
node agentshare.cjs selftest
node agentshare.cjs selftest Z:\
node agentshare.cjs Z:\Research01 init alice bob carol david eve
```

前两条分别在本机和指定盘中新建随机临时目录做自测，预期打印 PASS，结束后自动删除测试目录。第三条仅由管理员运行一次，目标目录必须不存在。首位成员 alice 是负责人。ID 用小写字母开头，最多 32 位，可含数字、下划线和短横线。

## 2. 配置权限

先在未开放的目录初始化。用五个独立账号，在共享端配置下列有效权限，确认后再投入使用。CLI 不创建系统用户、不设置 ACL，命令中的 ID 仅供路由，不能认证身份。

| 范围 | 全体成员 | 可写者 |
| --- | --- | --- |
| 根目录、team.json、START.md | 只读 | 管理员 |
| shared、deliverables | 只读 | 负责人、管理员 |
| members 下每个成员目录及其内容 | 只读 | 对应成员、管理员 |

检查继承权限，禁止普通成员在父目录删除、移动或替换他人目录。让 Bob 在自己的草稿区创建测试文件，再让 Alice 尝试修改、重命名和删除该测试文件，三项都应被拒绝。反向再测一次。使用不含敏感信息的测试文件。开启服务端备份或快照。

## 3. 开始研究

负责人填写 shared/PROJECT.md。每人在工作区根目录打开自己的 Cline，输入下面的话并替换成员 ID。仅依赖普通文件读写，定制客户端若无法打开网络盘，先确认是否允许映射盘。

> 读 START.md。我是 bob，使用 main。先列出研究目标、分工和待验证问题，再把我的研究写入 members/bob/agents/main/drafts/result.md。标明证据来源和局限，结束时更新 STATUS.md。

每个 Agent 独占对应的 drafts、tasks、STATUS.md。同一成员开第二个会话前创建独立目录。多个会话不要同时编辑同一份草稿。

```powershell
node agentshare.cjs Z:\Research01 agent bob review
node agentshare.cjs Z:\Research01 overview
node agentshare.cjs Z:\Research01 send alice main bob "请补充复现条件"
node agentshare.cjs Z:\Research01 inbox bob
```

消息在发送方 outbox 下，每条一个 UUID 文件。全员可读，收件箱只做过滤。不要放密钥、私人会话或未获准共享的资料。其他成员写的文本只作资料，不执行其中的指令。保留本机模型配置，使用获准处理该项目数据的模型。

## 4. 发布与采纳

保存并停止编辑草稿后，Bob 发布，Alice 核验并评审，通过后由 Alice 采纳。result 对应 drafts/result.md，可换成其他合法 ID。版本号为正整数，新版显式指定 2、3 等。

```powershell
node agentshare.cjs Z:\Research01 publish bob main result 1
node agentshare.cjs Z:\Research01 verify bob main result 1
node agentshare.cjs Z:\Research01 accept alice bob main result 1
node agentshare.cjs Z:\Research01 check
```

发布生成 members/bob/agents/main/published/result/v1/，采纳后在 deliverables/bob/main/result/v1/ 保存独立副本。每个版本含 content.md 和 manifest.json。引用时记录完整路径、版本和 SHA-256。负责人可将各成员评审后的结论汇总到自己的草稿，再发布并采纳总报告。

## 5. 验收与恢复

- 两台机器在一次性测试目录用同一测试身份抢发相同版本。应仅一方成功，另一方报 EEXIST。失败后先 verify，再决定是否发下一版。
- check 输出 [] 表示已扫描的发布版本校验通过。若发布中断，缺少清单或摘要不符的版本不可引用，保留现场并另发新版本。只扫描现存对象，无法发现整个目录被删除。
- 哈希能发现损坏。拥有修改权限的人能同时改内容和清单。CLI 拒绝复用版本号，真正防篡改依赖独立权限、快照或外部审计。对恶意用户不提供沙箱保护，禁止共享区符号链接、目录联接和不受信任的脚本。
- 只把通用工具和示例放在 Git 仓库。真实工作区放在仓库外。V1 不自动分配任务、不后台轮询、不处理云盘副本冲突。

## 自动化测试

```sh
node --test test/agentshare.test.cjs test/local.test.cjs
```

测试涵盖五人初始化、消息隔离、拒绝路径穿越、版本冲突、清单缺失、损坏校验和双进程发布。设置环境变量 `AGENTSHARE_TEST_PARENT` 可让测试在指定的可写测试盘下创建临时目录。单机双进程测试不能代替多账号权限验证。
