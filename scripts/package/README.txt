STLA-TDM - test data management
================================

Start
  1. Extract the whole zip to a folder you can write to (for example a folder under your user profile).
  2. Double-click "Start STLA-TDM.cmd". A window opens and your browser shows STLA-TDM.
     The program listens only on this computer (127.0.0.1); it needs no firewall rule and no administrator rights.
  3. Close the window to stop the program.

Your data
  Accounts, the approval of this computer and unsynced registrations are kept in
  %LOCALAPPDATA%\STLA-TDM\data, not in this folder. To upgrade, extract the new package into any other folder and start it:
  nothing needs to be copied, and your sign-in carries on.
  If the program cannot open its data it shows a recovery page instead of closing.

If the page does not open
  Open http://127.0.0.1:5180/ in a browser. If another program uses that address, start
  StlaTdm.Api.exe --Kestrel:Endpoints:Http:Url=http://127.0.0.1:5181 from a command window instead.

STLA-TDM - 测试数据管理
======================

启动
  1. 把整个压缩包解压到你有写入权限的文件夹（例如用户目录下的某个文件夹）。
  2. 双击“Start STLA-TDM.cmd”。会打开一个窗口，浏览器随后显示 STLA-TDM。
     程序只监听本机（127.0.0.1），不需要防火墙规则，也不需要管理员权限。
  3. 关闭那个窗口即可停止程序。

你的数据
  账号、本机的批准状态和尚未同步的登记保存在 %LOCALAPPDATA%\STLA-TDM\data，不在本文件夹里。
  升级时把新的程序包解压到任意其他文件夹再启动即可，不需要复制任何内容，登录状态也会保留。
  如果程序无法打开自己的数据，会显示恢复页面，而不是直接关闭。

页面没有打开时
  在浏览器中打开 http://127.0.0.1:5180/ 。如果该地址被其他程序占用，请在命令行窗口中运行
  StlaTdm.Api.exe --Kestrel:Endpoints:Http:Url=http://127.0.0.1:5181 。
