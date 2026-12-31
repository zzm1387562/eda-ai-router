using System;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

class BoardValues {
    public bool interview {get;set;}
    public int references {get;set;}

    public int layers {get;set;}
    public string flags {get;set;}
}
partial class RouterPet {
    CheckBox interview870;
    ComboBox refsBox,layersBox;
    TextBlock saveInfo;
    CheckBox[] checks761=new CheckBox[8];
    string[] options761=new string[]{"自动校正旋转方向","识别手动移动与删除","隔离异常元件","自动复核未决放件","允许预览后接受画布状态","允许预览后单件补放","断线后自动核对原窗口","详细恢复日志（本机）"};
    Button saveButton;
    Window results;
    long noticeUntil;
    string noticeTitle,noticeText;
    Brush noticeColor;
    ComboBox SelectValue(StackPanel parent,string label,int lo,int hi,string suffix,int stride){
        var line=Row(parent,label);
        var select=new ComboBox{Width=216,FontSize=13,Padding=Pad(6,4)};
        for(int n=lo;n<=hi;n+=stride)select.Items.Add(new ComboBoxItem{Tag=n,Content=n+suffix});
        select.SelectedValuePath="Tag";
        line.Children.Add(select);
        return select;
    }
    void BoardControls(StackPanel head){
        var label=Label(18,ink,true);label.Text="画板设置";head.Children.Add(label);
        saveInfo=Label(12,muted,false);saveInfo.Text="用于后续设计，与 EDA 的画板设置同步。";
        saveInfo.Margin=new Thickness(0,6,0,9);head.Children.Add(saveInfo);
        refsBox=SelectValue(head,"参考图数量",2,10," 张",1);

        layersBox=SelectValue(head,"板层数",2,8," 层",2);
        interview870=new CheckBox{Content="开画前详细询问设计要求",ToolTip="新板先确认用途、电流、接口、工艺等十项需求。续画不重复提问。",Margin=new Thickness(0,6,0,4)};
        head.Children.Add(interview870);
        var choices=new StackPanel{Margin=new Thickness(8,4,0,0)};
        for(int k=0;k<8;k++){
            var opt=new CheckBox{Content=options761[k],IsChecked=k!=7,Margin=new Thickness(2,3,2,3)};
            choices.Children.Add(opt);checks761[k]=opt;
        }
        choices.Children.Add(new TextBlock{Text="接受与补放需在原对话预览确认",TextWrapping=TextWrapping.Wrap,FontSize=12});
        head.Children.Add(new Expander{Header="写入校验与异常恢复",Content=choices,Margin=new Thickness(8,6,0,2)});
        saveButton=ActionButton("保存画板设置",violet);
        saveButton.HorizontalAlignment=HorizontalAlignment.Left;
        saveButton.Margin=new Thickness(86,10,0,10);
        saveButton.Click+=delegate{BoardRequest(true);};
        head.Children.Add(saveButton);
        var note=Label(12,muted,false);note.Text="右键按工程唤醒 AI，检查电路或继续画图。\n检查只读，继续画图会修改原工程。";
        note.LineHeight=20;head.Children.Add(note);
    }
    void SetBoard(BoardValues values){
        interview870.IsChecked=values.interview;refsBox.SelectedValue=values.references;
        layersBox.SelectedValue=values.layers;
        if(values.flags!=null&&values.flags.Length==8)for(int k=0;k<8;k++)checks761[k].IsChecked=values.flags[k]=='1';
        if(layersBox.SelectedIndex<0){
            layersBox.Items.Add(new ComboBoxItem{Tag=values.layers,Content=values.layers+" 层"});
            layersBox.SelectedValue=values.layers;
        }
    }
    bool boardBusy;
    async void BoardRequest(bool save){
        if(boardBusy)return;
        boardBusy=true;
        interview870.IsEnabled=refsBox.IsEnabled=layersBox.IsEnabled=saveButton.IsEnabled=false;
        foreach(var c in checks761)c.IsEnabled=false;
        saveInfo.Text=save?"保存中…":"正在读取画板设置…";
        saveInfo.Foreground=muted;
        try{
            string args=save?"board-save "+refsBox.SelectedValue+" 2 "+layersBox.SelectedValue:"board-get";
            if(save){args+=" ";foreach(var c in checks761)args+=c.IsChecked==true?"1":"0";args+=interview870.IsChecked==true?" 1":" 0";}
            var values=new JavaScriptSerializer().Deserialize<BoardValues>(await Command(args));
            SetBoard(values);
            saveInfo.Text=save?"已保存，后续设计将使用这些默认值。":"用于后续设计，与 EDA 的画板设置同步。";
            saveInfo.Foreground=save?green:muted;
        }catch{saveInfo.Text="读写失败，请确认安装完整后重新打开。";saveInfo.Foreground=amber;}
        finally{
            interview870.IsEnabled=refsBox.IsEnabled=layersBox.IsEnabled=true;
            saveButton.IsEnabled=refsBox.SelectedIndex>=0&&layersBox.SelectedIndex>=0;
            foreach(var c in checks761)c.IsEnabled=true;
            boardBusy=false;
        }
    }
    static Task<string> Command(string args,Action<string> progress=null,string input=null){
        return Task.Run(delegate{
            var dir=AppDomain.CurrentDomain.BaseDirectory;
            var node=System.IO.Path.GetFullPath(System.IO.Path.Combine(dir,@"..\runtime\node.exe"));
            var start=new ProcessStartInfo(node,"\""+System.IO.Path.Combine(dir,"commands.mjs")+"\" "+args){
                RedirectStandardInput=input!=null,CreateNoWindow=true,WorkingDirectory=dir,UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardError=true,StandardErrorEncoding=System.Text.Encoding.UTF8,StandardOutputEncoding=System.Text.Encoding.UTF8};
            using(var job=Process.Start(start)){
                job.ErrorDataReceived+=delegate(object sender,DataReceivedEventArgs e){
                    if(progress!=null&&e.Data!=null&&e.Data.StartsWith("EDA_PLATFORM "))progress(e.Data.Substring(13));
                };job.BeginErrorReadLine();
                if(input!=null){var data=System.Text.Encoding.UTF8.GetBytes(input);job.StandardInput.BaseStream.Write(data,0,data.Length);job.StandardInput.BaseStream.Close();}
                var output=job.StandardOutput.ReadToEnd();job.WaitForExit();
                if(String.IsNullOrWhiteSpace(output))throw new Exception("无法启动本机连接器，请确认安装完整。");
                if(job.ExitCode!=0)throw new Exception(output);
                return output;
            }
        });
    }
    void Notice(string caption,string body,Brush color,bool pending=false){
        noticeTitle=caption;noticeText=body;noticeColor=color;
        noticeUntil=pending?long.MaxValue:clock.ElapsedMilliseconds+Math.Max(4000,1000*prefs.Seconds);
        UpdateNotice();
    }
    void UpdateNotice(){
        if(noticeUntil==0)return;
        if(clock.ElapsedMilliseconds>=noticeUntil){
            noticeUntil=0;
            if(latest!=null)Paint(latest,old);
            if(!pinned)card.Visibility=Visibility.Hidden;
            return;
        }
        number.Text="EDA";number.Foreground=noticeColor;
        title.Text=noticeTitle;detail.Text=noticeText;
        foreach(var part in bars)part.Width=0;
        card.Visibility=Visibility.Visible;
    }
    void Report(string caption,string text){
        if(results==null){
            report=new TextBox{IsReadOnly=true,TextWrapping=TextWrapping.Wrap,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,FontSize=14,
                 Padding=new Thickness(20),Foreground=ink,Background=Brushes.White,BorderThickness=new Thickness(0)};
            results=new Window{Owner=this,Width=490,Height=410,FontFamily=FontFamily,Content=report,WindowStartupLocation=WindowStartupLocation.CenterScreen};
            results.Closing+=delegate(object s,System.ComponentModel.CancelEventArgs e){e.Cancel=true;results.Hide();};
        }
        report.Text=text;report.ScrollToHome();results.Title=caption;results.Topmost=Topmost;results.Show();
    }
    async void RunCommand(string action){
        if(working)return;
        working=true;long ticket40=generation40;
        direct.IsEnabled=check.IsEnabled=resume.IsEnabled=false;
        bool connect=action=="connect";
        string caption=(action=="check"?"检查电路 · 只读":"继续画图")+" · "+name860.Text;
        try{
            if(!connect){lastAction=clock.ElapsedMilliseconds;SelectAction(-1);UpdatePose();}
            if(connect)Notice("连接中","正在核对本机扩展",violet,true);
            else Report(caption,action=="check"?"正在识别已连接的平台，读取当前图纸做只读检查…":"正在识别已连接的平台，核对工程和断点…");
            bool waiting=true;
            string result;
            try{
                result=await Command(action+argument860,message=>Dispatcher.BeginInvoke(new Action(delegate(){
                    if(ticket40==generation40&&waiting&&!connect&&report!=null)report.Text=message+"…";
                })));
            }finally{waiting=false;}
            if(ticket40!=generation40)return;
            if(connect)Notice("EDA 已连接",result.Split('\n')[1].Trim(),green);
            else Report(caption,result);
        }catch(Exception ex){
            if(ticket40!=generation40)return;
            if(connect)Report("连接诊断 · "+name860.Text,ex.Message);
            else Report(caption,ex.Message);
        }finally{direct.IsEnabled=check.IsEnabled=resume.IsEnabled=true;working=false;}
    }
}
