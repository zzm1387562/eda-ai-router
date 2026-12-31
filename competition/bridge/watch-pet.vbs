Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
sh.Run """" & root & "\runtime\node.exe"" """ & root & "\watch-pet.cjs"" --watch", 0, False
