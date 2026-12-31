using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

partial class RouterPet {
    sealed class Win870 {
        public string id {get;set;}
        public string project {get;set;}
        public string title {get;set;}
        public override string ToString(){return (String.IsNullOrEmpty(title)?"已打开工程":title)+"   ·   "+project.Substring(0,Math.Min(10,project.Length));}
    }
    sealed class Reply870 {
        public string summary {get;set;}
        public string token {get;set;}
        public bool allowed {get;set;}
        public Win870[] windows {get;set;}
    }
    static readonly string[] platforms870={"codex","workbuddy","deepseek","doubao"};
    static readonly string[] titles870={"Codex","WorkBuddy","DeepSeek","豆包"};
    static readonly string[] keys870={"ref","model"};
    static readonly string[] fields870={"位号（已选可空）","型号或 C 编号"};
    MenuItem current870,swapItem870;
    static string ModeTitle870(string m){return m=="continue"?"续画保护":m=="check"?"只读检查":"设计";}
    async Task<Reply870> Desk870(object request,string argument){
        var serializer=new JavaScriptSerializer();
        var answer=await Command("desk"+argument,null,serializer.Serialize(request));
        return serializer.Deserialize<Reply870>(answer);
    }
    void Setup870(ContextMenu menu){
        direct.Header="重新连接本工程";
        direct.ToolTip="用当前平台重新核对工程和会话";
        var bind=new MenuItem{Header="连接另一个已打开的工程…"};
        bind.Click+=delegate{Attach870();};menu.Items.Add(bind);
        var clients=new MenuItem{Header="切换本工程平台"};
        for(int i=0;i<4;i++){
            int k=i;
            var item=new MenuItem{Header=titles870[k]};
            item.Click+=delegate{Change870("reconnect",platforms870[k],null);};clients.Items.Add(item);
        }
        menu.Items.Add(clients);
        current870=new MenuItem{Header="本工程模式"};
        foreach(string mode in new[]{"continue","check","design"}){
            string m=mode;
            var item=new MenuItem{Header=ModeTitle870(m)};
            item.Click+=delegate{Change870("mode",null,m);};current870.Items.Add(item);
        }
        menu.Items.Add(current870);
        swapItem870=new MenuItem{Header="续画 · 单件更改（原理图与 PCB）…"};
        swapItem870.Click+=delegate{Swap870(null);};menu.Items.Add(swapItem870);
        var audit=new MenuItem{Header="回读上次换型结果"};
        audit.Click+=delegate{Change870("audit",null,null);};menu.Items.Add(audit);
        menu.Opened+=delegate{
            bool bound=project860!=null;
            clients.IsEnabled=current870.IsEnabled=swapItem870.IsEnabled=audit.IsEnabled=bound&&!working;
            if(bound&&project860.petMode=="check")swapItem870.IsEnabled=false;
            bind.IsEnabled=!working;
            direct.Header=bound?"重新连接 · "+project860.platform:"连接已打开的工程…";
            current870.Header=bound?"本工程模式 · "+ModeTitle870(project860.petMode):"本工程模式";
            check.IsEnabled=!working;
            resume.IsEnabled=!working&&(!bound||project860.petMode!="check"&&!project860.paused);
        };
    }
    async void Change870(string op,string platform,string mode){
        if(working)return;
        if(project860==null){Attach870();return;}
        string argument=argument860,caption=name860.Text;
        working=true;
        try{
            Notice("核对中",caption,violet,true);
            var resp=await Desk870(new{op,platform,mode},argument);
            if(argument!=argument860)return;
            Notice("核对完成",caption,green);
            Report(caption,resp.summary);
        }catch(Exception e){if(argument==argument860){Notice("未完成",caption,amber);Report(caption,e.Message);}}
        finally{working=false;}
    }
    Window Form870(string title,StackPanel body,double height){
        return new Window{Title=title,Owner=this,FontFamily=FontFamily,Background=ColorOf("#F4F7FC"),Width=538,MinWidth=490,Height=Math.Min(SystemParameters.WorkArea.Height-32,height),MinHeight=340,Content=new ScrollViewer{Content=body,VerticalScrollBarVisibility=ScrollBarVisibility.Auto},WindowStartupLocation=WindowStartupLocation.CenterScreen};
    }
    async void Attach870(){
        if(working)return;
        working=true;
        try{
            var result=await Desk870(new{op="windows"},"");
            if(result.windows==null||result.windows.Length==0)throw new Exception("没有未绑定的工程。请先在另一个 EDA 窗口打开工程，已绑定工程可以从多工程面板定位。");
            var body=new StackPanel{Margin=new Thickness(22)};
            var popup=Form870("绑定已有工程",body,385);
            body.Children.Add(Caption760("选择已打开的工程",19,"#223754"));
            var list=new ComboBox{ItemsSource=result.windows,SelectedIndex=result.windows.Length==1?0:-1,Margin=new Thickness(0,8,0,14),Height=32};
            body.Children.Add(list);
            body.Children.Add(Caption760("用于本次连接的 AI 平台",14,"#223754"));
            var client=new ComboBox{ItemsSource=titles870,SelectedIndex=0,Height=32};body.Children.Add(client);
            body.Children.Add(Caption760("新绑定默认使用续画保护。不会创建图页，也不会切换之前工程的平台。Codex 和 WorkBuddy 会启动一次连接核验，可能消耗额度。",13,"#495879"));
            var go=ActionButton("连接此工程",violet);body.Children.Add(go);
            var status=Caption760("",13,"#934322");body.Children.Add(status);
            go.Click+=async delegate{
                var win=list.SelectedItem as Win870;if(win==null){status.Text="请选择工程。";return;}
                go.IsEnabled=false;list.IsEnabled=client.IsEnabled=false;status.Text="正在核对窗口与平台…";
                try{
                    var r=await Desk870(new{op="attach",window=win.id,project=win.project,platform=platforms870[client.SelectedIndex]},"");
                    status.Text=r.summary;status.Foreground=green;
                }catch(Exception e){status.Text=e.Message+" 请先核对多工程面板，若已绑定请对该桌宠重新连接。";}
            };
            popup.ShowDialog();
        }catch(Exception e){Report("连接已有工程",e.Message);}
        finally{working=false;}
    }
    void Swap870(string preview){
        if(preview==null&&(working||project860==null))return;
        string arg=argument860,caption=preview==null?name860.Text:"工程 2  ·  电源管理板";
        var body=new StackPanel{Margin=new Thickness(23)};
        body.Children.Add(Caption760("单件更改     "+caption,19,"#162F57"));
        body.Children.Add(Caption760("先在图上选中一个元件，或填写位号。型号留空会自动查找，优先使用库存里的同型号器件。",13,"#425578"));
        var boxes=new Dictionary<string,TextBox>();
        for(int i=0;i<keys870.Length;i++){
            var line=new DockPanel{Margin=new Thickness(0,4,0,4)};
            var label=Caption760(fields870[i],13,"#32496A");label.Width=144;
            line.Children.Add(label);var input=new TextBox{Padding=new Thickness(6,4,6,4),FontSize=14,MaxLength=320};
            boxes[keys870[i]]=input;line.Children.Add(input);body.Children.Add(line);
        }
        body.Children.Add(Caption760("有特殊要求，请在本工程的 AI 对话中说明。预览会核对原理图和 PCB，确认前不会换件。",13,"#775213"));
        var go=ActionButton("查找并预览",violet);go.Margin=new Thickness(0,8,0,8);body.Children.Add(go);
        var msg=Caption760("",13,"#314C70");body.Children.Add(msg);
        var confirm=new StackPanel{Visibility=Visibility.Collapsed};body.Children.Add(confirm);
        var backup=new TextBox{Padding=new Thickness(5),MaxLength=240};
        confirm.Children.Add(Caption760("备份文件或备份版本名称",13,"#3F5276"));confirm.Children.Add(backup);
        var allow=new CheckBox{Content="已备份并逐脚核实兼容，授权仅更换此位号。替换不可撤销。",Margin=new Thickness(0,10,0,10)};
        confirm.Children.Add(allow);
        var commit=ActionButton("确认换型",violet);confirm.Children.Add(commit);
        if(preview!=null){
            var layout=new Grid{Width=516,Height=308,Background=ColorOf("#F4F7FC")};TextBlock.SetFontFamily(layout,FontFamily);layout.Children.Add(body);
            layout.Measure(new Size(516,308));layout.Arrange(new Rect(0,0,516,308));layout.UpdateLayout();
            var bitmap=new RenderTargetBitmap(516,308,96,96,PixelFormats.Pbgra32);bitmap.Render(layout);
            var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(bitmap));using(var f=File.Create(preview))png.Save(f);
            return;
        }
        var pane=Form870("单件更改 · "+caption,body,374);
        bool pending=false;string token="";
        pane.Closing+=delegate(object sender,System.ComponentModel.CancelEventArgs e){e.Cancel=pending;};
        go.Click+=async delegate{
            if(arg!=argument860){msg.Text="工程已改变，请关闭后重试。";return;}

            var data=boxes.ToDictionary(x=>x.Key,x=>x.Value.Text.Trim());
            data["op"]="plan";data["ref"]=data["ref"].ToUpperInvariant();
            foreach(var input in boxes.Values)input.IsReadOnly=true;
            go.IsEnabled=false;pending=true;msg.Text="正在回读原理图和 PCB…";
            try{
                var r=await Desk870(data,arg);msg.Text=r.summary;
                if(r.allowed){pane.Height=Math.Min(SystemParameters.WorkArea.Height-32,666);token=r.token;confirm.Visibility=Visibility.Visible;confirm.BringIntoView();}
            }catch(Exception e){msg.Text=e.Message;}
            finally{pending=false;if(token==""){go.IsEnabled=true;foreach(var input in boxes.Values)input.IsReadOnly=false;}}
        };
        commit.Click+=async delegate{
            if(arg!=argument860||allow.IsChecked!=true||backup.Text.Trim().Length<3){msg.Text="请核对工程、备份和授权。";return;}
            pending=true;commit.IsEnabled=false;msg.Text="正在依次更换并回读，期间请勿切换图页。";
            try{msg.Text=(await Desk870(new{op="commit",token,confirm=true,backup=backup.Text.Trim()},arg)).summary;}
            catch(Exception e){msg.Text=e.Message;}
            finally{pending=false;confirm.Visibility=Visibility.Collapsed;}
        };
        working=true;try{pane.ShowDialog();}finally{working=false;}
    }
}
