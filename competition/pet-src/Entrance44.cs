using System;
using System.IO;
using System.Threading;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Web.Script.Serialization;

// This latch tracks launches, not focus or HWND visibility. A recreated window in
// the same editor process is still the same launch, even after a long hide.
sealed class FirstOpen44 {
    public bool LoginHandled;
    public readonly List<string> Seen=new List<string>();
    string pending="";
    long since;
    public bool Login(bool requested,bool haveEditor,bool enabled){
        if(!requested||LoginHandled)return false;
        LoginHandled=true;
        return enabled&&!haveEditor;
    }
    public void ForgetCandidate(){pending="";}
    public bool Admit(string key,bool visible,bool enabled,long now){
        if(!visible||String.IsNullOrEmpty(key)){ForgetCandidate();return false;}
        if(Seen.Contains(key))return false;
        if(!enabled){Remember(key);return false;}
        if(pending!=key){pending=key;since=now;return false;}
        if(now-since<350)return false; // skip transient startup windows
        Remember(key);return true;
    }
    public void Remember(string key){
        ForgetCandidate();
        if(String.IsNullOrEmpty(key)||Seen.Contains(key))return;
        Seen.Add(key);if(Seen.Count>20)Seen.RemoveAt(0);
    }
}

partial class RouterPet {
    const int JumpCount44=240;
    const double JumpHeight44=208.0*336.0/240.0;
    static EventWaitHandle loginEvent44;
    readonly FirstOpen44 first44=new FirstOpen44();
    string editorKey44="";
    bool autoVisible44=true,entering44,desktop44;
    long begin44,firstPaint44;
    double shift44;
    Sheets intro44;
    bool AutoEnabled44(){
        if(verifying)return true;
        try{
            var p=FileName("eda-auto.json");
            return !File.Exists(p)||new JavaScriptSerializer().Deserialize<AutoPref>(File.ReadAllText(p)).enabled;
        }catch{return false;}
    }
    void LoadEntry44(){
        if(verifying)return;
        try{
            string file=FileName("eda-auto.json");
            if(!File.Exists(file)){
                string parent=System.IO.Path.GetDirectoryName(folder);
                for(int n=44;n>=19;n--){
                    var oldFile=System.IO.Path.Combine(parent,"pet-075"+n,"eda-auto.json");
                    if(File.Exists(oldFile)){File.Copy(oldFile,file,false);break;}
                }
            }
        }catch{}
        try{
            foreach(string k in File.ReadAllLines(FileName("entrance-seen.txt")))if(k.Length<60)first44.Remember(k);
        }catch{}
    }
    void SaveEntry44(){
        if(verifying)return;
        try{File.WriteAllLines(FileName("entrance-seen.txt"),first44.Seen.ToArray());}catch{}
    }
    void CheckLaunch44(bool missing,long now){
        // A logon or watchdog launch is always silent.
        if(loginEvent44!=null)loginEvent44.WaitOne(0);
        if(missing){
            first44.ForgetCandidate();
            if(entering44&&!desktop44)EndEntry44();
            return;
        }
        string token=lifetimePid+"."+editorStarted44;
        if(editorKey44!=token){
            editorKey44=token;
            autoVisible44=AutoEnabled44()&&!Hidden860();
            if(!autoVisible44){first44.Remember(token);SaveEntry44();}
            
        }
    }
    long editorStarted44;
    bool ReadyEntry44(IntPtr h,Rect bounds){
        if(!autoVisible44||h==IntPtr.Zero)return false;
        if(first44.Seen.Contains(editorKey44))return true;
        if(bounds.Width<300||bounds.Height<200){first44.ForgetCandidate();return false;}
        if(entering44&&desktop44)first44.Remember(editorKey44);
        else if(!first44.Admit(editorKey44,true,true,clock.ElapsedMilliseconds))return false;
        SaveEntry44();
        if(entering44&&desktop44){
            // The user launched EDA while the desktop greeting was playing.
            desktop44=false;sprite.Opacity=1;
        }else if(count860==1)BeginEntry44(false);
        return true;
    }
    void BeginEntry44(bool desktop){
        if(entering44)EndEntry44();
        entering44=true;desktop44=desktop;
        begin44=clock.ElapsedMilliseconds;firstPaint44=-1;previous=-1;
        card.Opacity=0;sprite.Opacity=1;sprite.Source=null;
        SetEntrySize44(true);
        intro44=new Sheets();
        for(int i=0;i<3;i++)intro44.Get(8,i*12);
        cache.Get(0,0);
        if(!verifying)SvcLog(desktop?"welcome-login":"welcome-editor");
    }
    void SetEntrySize44(bool jump){
        double h=jump?JumpHeight44:208;
        viewport.Height=h;Canvas.SetTop(viewport,355-h);sprite.Height=h*3;
    }
    void DisplayEntry44(BitmapSource sheet,int frame){
        sprite.Source=sheet;
        Canvas.SetLeft(sprite,-208*(frame%4));
        Canvas.SetTop(sprite,-JumpHeight44*((frame%12)/4));
    }
    void OffsetEntry44(double target){
        if(Math.Abs(target-shift44)<.01)return;
        if(!verifying)Left+=target-shift44;
        shift44=target;
    }
    void EndEntry44(){
        if(!entering44)return;
        entering44=false;desktop44=false;intro44=null;previous=-1;
        OffsetEntry44(0);
        card.Opacity=1;sprite.Opacity=1;SetEntrySize44(false);
        if(verifying){sprite.Source=null;return;}
        var normal=cache.Get(motion.Clip,motion.Index);
        if(normal!=null)Display(normal,motion.Index);else sprite.Source=null;
    }
    static double EntryShift44(int f){return 1-Motion.Ease((f-109)/21.0);}
    static double EntryFade44(int f){return 1-Motion.Ease((f-210)/29.0);}
    bool AdvanceEntry44(long now){
        if(!entering44)return false;
        bool desktop=desktop44;
        int frame=firstPaint44<0?0:(int)Math.Max(0,(now-firstPaint44)*60/1000);
        if(frame>=JumpCount44||intro44.Broken||(firstPaint44<0&&now-begin44>1800)){
            EndEntry44();
            if(desktop){Hide();return true;}
            return false;
        }
        var sheet=intro44.Get(8,frame);
        if(sheet==null)return true;
        if(firstPaint44<0)firstPaint44=now;
        if(previous==8000+frame)return true;
        if(previous<8000||frame/12!=(previous-8000)/12){
            for(int j=1;j<=3&&frame+j*12<JumpCount44;j++)intro44.Get(8,frame+j*12);
        }
        // At screen right the clip starts flush with the edge. Ease back to
        // the normal inset once the complete sprite has entered the frame.
        double inset=Math.Min(12,Math.Max(0,area.Right-Width-Left+shift44));
        OffsetEntry44(inset*EntryShift44(frame));
        card.Opacity=desktop?0:Motion.Ease((frame-168)/18.0);
        sprite.Opacity=desktop?EntryFade44(frame):1;
        previous=8000+frame;DisplayEntry44(sheet,frame);
        return true;
    }
    void TestEntry44(string dest){
        var f=new FirstOpen44();
        if(!f.Login(true,false,true)||f.Login(true,false,true)||new FirstOpen44().Login(true,true,true)||new FirstOpen44().Login(true,false,false))
            throw new Exception("login latch");
        if(f.Admit("1.100",false,true,0)||f.Admit("1.100",true,true,500)||!f.Admit("1.100",true,true,900))throw new Exception("first visible EDA launch");
        for(int i=0;i<50;i++)if(f.Admit("1.100",false,true,i*15000+1000)||f.Admit("1.100",true,true,i*15000+9200)||f.Admit("1.100",true,true,i*15000+10900))throw new Exception("restore replay");
        if(f.Admit("1.200",true,true,900000)||!f.Admit("1.200",true,true,900500)||f.Admit("1.100",true,true,902000))throw new Exception("relaunch or PID reuse");
        if(f.Admit("2.300",true,false,990000)||f.Admit("2.300",true,true,991000)||f.Admit("2.300",true,true,992000))throw new Exception("manual show");
        if(EntryShift44(65)!=1||EntryShift44(140)!=0||EntryFade44(239)!=0)throw new Exception("entry envelope");
        // Exercise the same handover used when Windows starts both programs.
        var hostRect=new Rect(0,0,1200,800);
        editorKey44="11.2000";
        BeginEntry44(true);
        var waiting=intro44;
        if(!ReadyEntry44(new IntPtr(101),hostRect)||!entering44||desktop44||intro44!=waiting)throw new Exception("double greeting");
        EndEntry44();
        if(!ReadyEntry44(new IntPtr(102),hostRect)||entering44||intro44!=null||viewport.Height!=208)throw new Exception("window recreation");
        editorKey44="11.5000";
        first44.Admit(editorKey44,true,true,clock.ElapsedMilliseconds-500);
        if(!ReadyEntry44(new IntPtr(103),hostRect)||!entering44||desktop44)throw new Exception("new editor");
        EndEntry44();
        if(!ReadyEntry44(new IntPtr(103),hostRect)||entering44)throw new Exception("interrupted entry replay");
        editorKey44="";
        for(int j=0;j<20;j++){
            var b=Sheets.Load(8,j);
            if(b.PixelWidth!=960||b.PixelHeight!=1008)throw new Exception("welcome sprite atlas");
        }
        var visual=new DrawingVisual();
        SetEntrySize44(true);card.Opacity=0;
        using(var dc=visual.RenderOpen()){
            dc.DrawRectangle(ColorOf("#1F2A3B"),null,new Rect(0,0,1200,334));
            int col=0;
            foreach(int n in new[]{35,99,115,136,239}){
                DisplayEntry44(Sheets.Load(8,n/12),n);
                root.Measure(new Size(320,355));root.Arrange(new Rect(0,0,320,355));root.UpdateLayout();
                var bitmap=new RenderTargetBitmap(320,355,96,96,PixelFormats.Pbgra32);
                bitmap.Render(root);
                var crop=new CroppedBitmap(bitmap,new Int32Rect(80,21,240,334));
                dc.DrawImage(crop,new Rect(240*col++,0,240,334));
            }
        }
        var render=new RenderTargetBitmap(1200,334,96,96,PixelFormats.Pbgra32);
        render.Render(visual);
        var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(render));
        using(var stream=File.Create(dest+".welcome.png"))png.Save(stream);
        SetEntrySize44(false);sprite.Source=null;card.Opacity=1;
    }
}
