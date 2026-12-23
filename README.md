# STLA-TDM

**English** · [简体中文](README.zh-CN.md)

STLA-TDM helps calibration teams keep vehicle test results and original files together. Record a test on your Windows computer, then let colleagues find it by vehicle ID, test name or filename.

## Download for Windows x64

[Open the latest release](https://github.com/yongkang2/STLA-TDM/releases/latest) and choose **one** file under **Assets**.

| If you want to… | Download | Then |
| --- | --- | --- |
| Start right away | `STLA-TDM.exe` | Save it in a folder you plan to keep and double-click it. |
| Install with a desktop shortcut | `STLA-TDM-…-win-x64.zip` | Extract the ZIP, run `Install STLA-TDM.cmd`, then open the shortcut. |

Both downloads open the same app in your default browser. You can skip the source code and checksum files.

[Already using STLA-TDM? How to upgrade](docs/guides/workspace.md#upgrade-on-the-same-computer)

## Join your team

1. Ask your administrator for the team's shared folder path. Check that you can open it in Windows File Explorer.
2. Register a local account in STLA-TDM and enter the folder path when prompted.
3. Select **Send request**. Once an administrator approves this computer, select **Check again**.

If the app says there is no team, confirm the path with your administrator. Only the person setting up the team should create it.

## Record your first test

1. Open a project from **Overview** and choose **Test records → New record**.
2. Enter the vehicle identifier and test name, for example `CAR-07` and `Cold start`, then save.
3. Wait for **Saved and published to the shared drive**. If the record is saved only on this computer, colleagues can't see it yet.
4. To share original files, open the published record, choose **Files → Add files** and wait for the upload to finish.

To find the test later, open the same project and search for `CAR-07`.

[Workspace guide](docs/guides/workspace.md) · [What's new in 1.1.1](docs/releases/1.1.1.md) · [1.1.0](docs/releases/1.1.0.md) · [1.0.3](docs/releases/1.0.3.md) · [1.0.2](docs/releases/1.0.2.md) · [Developer guide](docs/DEVELOPMENT.md)
