' Chay bo cap nhat Dai Duong CAPTCHA an (Task Scheduler goi moi 15 phut).
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\update.ps1""", 0, True
