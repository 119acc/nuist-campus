package life.nuistcampus.app;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import android.app.AlertDialog;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public class MainActivity extends Activity {
    final String origin="https://appassets.androidplatform.net";
    WebView web;
    final java.util.concurrent.ExecutorService fetchPool=java.util.concurrent.Executors.newFixedThreadPool(3);
    final java.util.concurrent.ConcurrentHashMap<String,String> fetchResults=new java.util.concurrent.ConcurrentHashMap<>();
    private static String fetchBulletinBlocking(String url){
        try{
            if(url==null||url.length()>600)return "";
            java.net.URI p=new java.net.URI(url);
            if(!"https".equalsIgnoreCase(p.getScheme())||p.getUserInfo()!=null||p.getPort()!=-1
               ||!"bulletin.nuist.edu.cn".equalsIgnoreCase(p.getHost()))return "";
            java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL(url).openConnection();
            try{
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(6000);c.setReadTimeout(9000);
                c.setRequestProperty("Accept","text/html,application/xhtml+xml");
                c.setRequestProperty("User-Agent","Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36");
                int st=c.getResponseCode();
                if(st<200||st>=300)return "";
                byte[] raw;
                try(InputStream input=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    byte[] buf=new byte[8192];int n;
                    while((n=input.read(buf))>0){
                        if(out.size()+n>1600000)return "";
                        out.write(buf,0,n);
                    }
                    raw=out.toByteArray();
                }
                // 公告栏主机可能返回无 Content-Encoding 头的 gzip 内容，按魔数判断。
                if(raw.length>2&&(raw[0]&0xff)==0x1f&&(raw[1]&0xff)==0x8b){
                    try(java.util.zip.GZIPInputStream gz=new java.util.zip.GZIPInputStream(new ByteArrayInputStream(raw));
                        ByteArrayOutputStream out=new ByteArrayOutputStream()){
                        byte[] buf=new byte[8192];int n;
                        while((n=gz.read(buf))>0){
                            if(out.size()+n>1600000)return "";
                            out.write(buf,0,n);
                        }
                        return new String(out.toByteArray(),StandardCharsets.UTF_8);
                    }
                }
                return new String(raw,StandardCharsets.UTF_8);
            }finally{c.disconnect();}
        }catch(Exception e){return "";}
    }
    ValueCallback<Uri[]> upload;
    static final int PICK=9, SAVE=10, SAVE_TEXT=11;
    private String pendingSaveText, pendingSaveMime;
    final List<String> apps=Arrays.asList("com.cainiao.wireless","com.tencent.mm","com.chaoxing.mobile","com.klcxkj.zqxy","com.qiekj.user");
    private static boolean nuistHost(String host){
        if(host==null)return false;
        host=host.toLowerCase(Locale.ROOT);
        return host.equals("nuist.edu.cn")||host.endsWith(".nuist.edu.cn");
    }
    private static boolean isSafeWebUri(Uri u){
        if(u==null)return false;
        String s=u.getScheme(), h=u.getHost();
        if(s==null||!(s.equalsIgnoreCase("http")||s.equalsIgnoreCase("https")))return false;
        if(h==null||h.isEmpty()||u.getUserInfo()!=null)return false;
        int p=u.getPort();
        return p==-1||(s.equalsIgnoreCase("http")&&p==80)||(s.equalsIgnoreCase("https")&&p==443);
    }
    private static boolean isDownloadUrl(Uri u){
        if(u==null||u.getPath()==null)return false;
        return u.getPath().toLowerCase(Locale.ROOT).matches(".*\\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|apk|mp4|mp3)$");
    }
    void external(Uri uri){
        if(uri==null)return;
        String scheme=uri.getScheme();
        try{
            if("https".equals(scheme)||"http".equals(scheme)){
                if(uri.getHost()==null)return;
                startActivity(new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE));
                return;
            }
            if("tel".equals(scheme)){startActivity(new Intent(Intent.ACTION_DIAL,uri));return;}
            if("mailto".equals(scheme)){startActivity(new Intent(Intent.ACTION_SENDTO,uri));return;}
            android.widget.Toast.makeText(this,"暂不支持打开此类外部链接",0).show();
        }catch(Exception e){
            android.widget.Toast.makeText(this,"没有找到可处理该链接的应用",0).show();
        }
    }
    private WebView reader;
    private boolean barsDark=false;
    private final java.util.concurrent.atomic.AtomicReference<String> pendingRoute=new java.util.concurrent.atomic.AtomicReference<>("");
    private android.widget.TextView siteTitleView,siteSubView,siteErrorText;
    private android.widget.ProgressBar siteProgress;
    private android.widget.LinearLayout siteErrorBar;
    private String siteCurrentUrl="";
    // 读校历正文，并按官网 DOM 的日期单元格提取节假日/寒暑假休课日：
    // 节假日常以节日名（如“国庆节”）标注，其后相邻休息日标“休”；寒暑假整行标注行名。
    private static final String CAL_READER_JS =
        "(()=>{var names=['元旦节','元旦','春节','除夕','清明节','劳动节','端午节','中秋节','国庆节'];"
        +"var lines=[];var last='';"
        +"document.querySelectorAll('td[id]').forEach(function(td){"
        +"if(!/^gl_[0-9]{8}$/.test(td.id))return;"
        +"var id=td.id.slice(3);"
        +"var lunar=td.querySelector('.show-detail-td-lunar_calendar');"
        +"var txt=lunar?lunar.textContent.trim():'';"
        +"var tr=td.closest('tr');"
        +"var labels=tr?Array.prototype.map.call(tr.querySelectorAll('.show-detail-td-label'),function(x){return x.textContent.trim();}):[];"
        +"var vac=labels.indexOf('寒假')>=0?'寒假':labels.indexOf('暑假')>=0?'暑假':'';"
        +"var name='';"
        +"if(vac){name=vac;last='';}"
        +"else if(txt==='休'){name=last||'休';}"
        +"else if(names.indexOf(txt)>=0){name=txt;last=name;}"
        +"else{last='';}"
        +"if(name)lines.push(id.slice(0,4)+'-'+id.slice(4,6)+'-'+id.slice(6,8)+'|'+name);"
        +"});"
        +"return document.body.innerText+'\\n#REST_DAYS\\n'+lines.join('\\n');})()";
    private void calendarResult(WebView from,String raw){
        if(from!=reader)return;
        reader=null;
        from.destroy();
        web.evaluateJavascript("if(window.schoolCalendar)window.schoolCalendar("+raw+")",null);
    }
    // 教务一键导入：独立 eduWeb 覆盖窗口，复用拾光原版脚本与 glass-timetable 的 SHIM_JS/NativeBridge 契约。
    private android.widget.FrameLayout container;
    private WebView eduWeb;
    private android.widget.LinearLayout eduRoot;
    private android.widget.TextView eduStatus;
    private String eduPending="";
    private String eduError="";
    private String eduCourses="", eduSlots="", eduTermStart="";
    private static final String SHIM_JS =
        "(function(){" +
        "  if (window.shiguangBridgePromise) return;" +
        "  var seq = 0;" +
        "  var pending = {};" +
        "  window.__sgResolve = function(id, value) {" +
        "    var cb = pending[id];" +
        "    if (!cb) return;" +
        "    delete pending[id];" +
        "    try { cb(value); } catch (e) { console.log(e); }" +
        "  };" +
        "  function call(method, args) {" +
        "    return new Promise(function(resolve) {" +
        "      var id = ++seq;" +
        "      pending[id] = resolve;" +
        "      try {" +
        "        NativeBridge[method].apply(NativeBridge, [id].concat(args));" +
        "      } catch (e) {" +
        "        delete pending[id];" +
        "        resolve(null);" +
        "      }" +
        "    });" +
        "  }" +
        "  window.shiguangBridgePromise = {" +
        "    showAlert: function(t, m, b) {" +
        "      return call('showAlert', [String(t == null ? '' : t), String(m == null ? '' : m), String(b == null ? '确定' : b)]);" +
        "    }," +
        "    showPrompt: function(t, m, d) {" +
        "      return call('showPrompt', [String(t == null ? '' : t), String(m == null ? '' : m), String(d == null ? '' : d)]);" +
        "    }," +
        "    showSingleSelection: function(t, o, d) {" +
        "      return call('showSingleSelection', [String(t == null ? '' : t), String(o == null ? '[]' : o), (d == null ? 0 : d)]);" +
        "    }," +
        "    saveCourseConfig: function(j) {" +
        "      return call('saveCourseConfig', [String(j == null ? '{}' : j)]);" +
        "    }," +
        "    savePresetTimeSlots: function(j) {" +
        "      return call('savePresetTimeSlots', [String(j == null ? '[]' : j)]);" +
        "    }," +
        "    saveComboSchedule: function(j) {" +
        "      return call('saveComboSchedule', [String(j == null ? '{}' : j)]);" +
        "    }," +
        "    saveImportedCourses: function(j) {" +
        "      return call('saveImportedCourses', [String(j == null ? '[]' : j)]);" +
        "    }" +
        "  };" +
        "  window.shiguangBridge = {" +
        "    showToast: function(m) { try { NativeBridge.showToast(String(m == null ? '' : m)); } catch (e) {} }," +
        "    notifyTaskCompletion: function() { try { NativeBridge.notifyTaskCompletion(); } catch (e) {} }" +
        "  };" +
        "})();";

    private String assetText(String path){
        try(InputStream in=getAssets().open(path)){
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            byte[] buf=new byte[8192];int n;
            while((n=in.read(buf))>0)out.write(buf,0,n);
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }catch(IOException e){return "";}
    }
    private void sgResolve(WebView target,int id,String jsValue){
        if(target!=null&&target==eduWeb)target.evaluateJavascript("window.__sgResolve("+id+", "+jsValue+")",null);
    }
    private void runEduScript(){
        if(eduWeb==null)return;
        String adapter=assetText("adaptors/nuist.js");
        if(adapter.isEmpty()){Toast.makeText(this,"适配脚本缺失",0).show();return;}
        eduStatus.setText("正在读取教务课表…");
        eduStatus.setTextColor(0xff17624e);
        // SHIM_JS 自带幂等守卫；原版脚本包在独立函数作用域内执行，避免同一页面重复点击时顶层 const 重复声明报错。
        String wrapped=SHIM_JS+"\n(function(){try{\n"+adapter+"\n}catch(e){if(window.shiguangBridge)window.shiguangBridge.showToast('脚本执行异常：'+(e&&e.message?e.message:String(e)));}\n})();";
        eduWeb.evaluateJavascript(wrapped,null);
    }
    private android.graphics.drawable.GradientDrawable roundBg(int color,float radius){
        android.graphics.drawable.GradientDrawable d=new android.graphics.drawable.GradientDrawable();
        d.setColor(color);d.setCornerRadius(radius);return d;
    }
    private void openEdu(){
        if(eduWeb!=null)return;
        eduPending="";eduError="";eduCourses="";eduSlots="";eduTermStart="";
        final int dp=(int)(getResources().getDisplayMetrics().density+0.5f);
        eduRoot=new android.widget.LinearLayout(this);
        eduRoot.setOrientation(android.widget.LinearLayout.VERTICAL);
        eduRoot.setBackgroundColor(0xfff4f0e6);
        eduRoot.setBackgroundColor(0xfff4f0e6);

        android.widget.LinearLayout bar=new android.widget.LinearLayout(this);
        bar.setOrientation(android.widget.LinearLayout.VERTICAL);
        bar.setPadding(14*dp,12*dp,14*dp,9*dp);
        bar.setBackgroundColor(0xfffffdf7);

        android.widget.LinearLayout topRow=new android.widget.LinearLayout(this);
        topRow.setOrientation(android.widget.LinearLayout.HORIZONTAL);
        topRow.setGravity(android.view.Gravity.CENTER_VERTICAL);
        android.widget.Button back=new android.widget.Button(this);
        back.setText("‹ 返回");back.setTextSize(13);back.setAllCaps(false);
        back.setTextColor(0xff17624e);
        back.setBackground(roundBg(0xffe3efe9,12*dp));
        back.setPadding(10*dp,5*dp,11*dp,6*dp);
        back.setMinHeight(0);back.setMinimumHeight(0);back.setMinWidth(0);back.setMinimumWidth(0);
        back.setOnClickListener(v->closeEdu("已取消本次教务导入"));
        topRow.addView(back,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT));
        android.widget.TextView title=new android.widget.TextView(this);
        title.setText("教务课表导入");title.setTextSize(17);
        title.setTextColor(0xff17231f);title.setGravity(android.view.Gravity.CENTER);
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        topRow.addView(title,new android.widget.LinearLayout.LayoutParams(0,
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,1));
        android.widget.TextView badge=new android.widget.TextView(this);
        badge.setText("南信大 · 金智教务");badge.setTextSize(10.5f);
        badge.setTextColor(0xff758079);
        topRow.addView(badge,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT));
        bar.addView(topRow);

        eduStatus=new android.widget.TextView(this);
        eduStatus.setTextSize(12);eduStatus.setTextColor(0xff66736c);
        eduStatus.setLineSpacing(2*dp,1.0f);
        eduStatus.setPadding(2*dp,7*dp,2*dp,0);
        eduStatus.setText("登录教务后打开「我的课表」，再点底部「一键导入当前课表」");
        bar.addView(eduStatus);
        eduRoot.addView(bar);

        eduWeb=new WebView(this);
        eduWeb.setBackgroundColor(0xffffffff);
        WebSettings s=eduWeb.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setLoadsImagesAutomatically(true);
        // 与 glass-timetable 保持一致，兼容门户页加载 http 明文子资源/iframe。
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(eduWeb,true);
        eduWeb.addJavascriptInterface(new SgBridge(),"NativeBridge");
        eduWeb.setDownloadListener((url,ua,contentDisposition,mimetype,length)->doDownload(url,contentDisposition,mimetype,null));
        eduWeb.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                String scheme=u.getScheme(),host=u.getHost();
                if(scheme!=null&&(scheme.equals("https")||scheme.equals("http"))&&nuistHost(host)){
                    return false;
                }
                external(u);return true;
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError error){
                if(req.isForMainFrame())Toast.makeText(MainActivity.this,"网页加载异常（错误码 "+error.getErrorCode()+"）",0).show();
            }
            @Override public void onPageFinished(WebView v,String url){
                if(eduWeb!=v)return;
                // 只注入桥接垫片，不自动运行脚本；等用户登录并打开课表后点按钮。
                v.evaluateJavascript(SHIM_JS,null);
            }
        });
        eduRoot.addView(eduWeb,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.MATCH_PARENT,0,1));

        android.widget.LinearLayout bottom=new android.widget.LinearLayout(this);
        bottom.setOrientation(android.widget.LinearLayout.VERTICAL);
        bottom.setPadding(12*dp,9*dp,12*dp,12*dp);
        bottom.setBackgroundColor(0xfffffdf7);
        android.widget.TextView tip=new android.widget.TextView(this);
        tip.setText("在教务网页登录并打开课表后，再点下方按钮");tip.setTextSize(11.5f);tip.setTextColor(0xff758079);
        tip.setPadding(2*dp,0,2*dp,7*dp);
        bottom.addView(tip,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT));
        android.widget.Button runBtn=new android.widget.Button(this);
        runBtn.setText("一键导入当前课表");runBtn.setTextSize(15);runBtn.setAllCaps(false);
        runBtn.setTextColor(0xfffffaf0);
        runBtn.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        runBtn.setBackground(roundBg(0xff17624e,14*dp));
        runBtn.setPadding(14*dp,11*dp,14*dp,12*dp);
        runBtn.setMinHeight(0);runBtn.setMinimumHeight(0);runBtn.setMinWidth(0);runBtn.setMinimumWidth(0);
        runBtn.setOnClickListener(v->runEduScript());
        bottom.addView(runBtn,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
            android.widget.LinearLayout.LayoutParams.WRAP_CONTENT));
        eduRoot.addView(bottom);

        container.addView(eduRoot,new android.widget.FrameLayout.LayoutParams(
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT));
        container.bringChildToFront(eduRoot);
        eduRoot.setAlpha(0f);eduRoot.animate().alpha(1f).setDuration(140).start();
        eduWeb.loadUrl("https://jwxt.nuist.edu.cn/");
    }
    private void closeEdu(String message){
        if(eduRoot!=null)container.removeView(eduRoot);
        if(eduWeb!=null){eduWeb.stopLoading();eduWeb.destroy();}
        eduWeb=null;eduRoot=null;
        if(message!=null&&!message.isEmpty()){
            eduError=message;
            final String m=message;
            if(web!=null)web.evaluateJavascript("window.__onEduError&&window.__onEduError("+JSONObject.quote(m)+")",null);
        }
    }
    private static final String AUTH_PAGE_FIX_JS =
        "(()=>{"
        + "if(document.getElementById('nuist-auth-fix'))return;"
        + "var st=document.createElement('style');st.id='nuist-auth-fix';"
        + "st.textContent='html,body{height:auto!important;min-height:100%!important;position:static!important;overflow-y:auto!important;background-image:none!important;background-color:#ffffff!important;}.index_login2{height:auto!important;overflow:visible!important;width:calc(100% - 36px)!important;max-width:420px;margin:0 auto!important;}.header.school-logo{height:auto!important;min-height:0!important;margin:2px 0 6px!important;padding:2px 0!important;display:block!important;}.school-logo img{max-width:210px!important;width:auto!important;height:auto!important;max-height:54px!important;border-radius:0!important;display:block!important;margin:0 auto!important;}.school-logo img:not([src]){display:none!important;height:0!important;}.language-div{margin:2px 4px!important;position:relative!important;z-index:2!important;}.form .input_box input,.form .input_add input{margin-top:8px!important;height:32px!important;padding:5px 0!important;font-size:15px!important;}.form .input_add img{margin-top:6px!important;height:34px!important;}.remember-me{margin-top:8px!important;font-size:12px!important;}.main .btns{margin-top:10px!important;}.main .btn_login{height:40px!important;line-height:40px!important;font-size:15px!important;}.btns_d{margin-top:10px!important;}.btns_d .forget_pwd{margin-top:8px!important;}.ge-wrapper-footer{margin-top:10px!important;}';"
        + "(document.head||document.documentElement).appendChild(st);"
        + "if(!window.__nuistAuthEnter){window.__nuistAuthEnter=true;document.addEventListener('keydown',function(e){if(e.key==='Enter'||e.keyCode===13||e.keyCode===66){var b=document.querySelector('#pwdLoginDiv #login_submit');if(b){e.preventDefault();b.click();}}},true);}"
        + "})();";

    // 校园官网覆盖窗口：内嵌原生浏览器（进度条、网页内后退、刷新、重试、系统浏览器与文件选择）。
    private android.widget.FrameLayout siteRoot;
    private WebView siteWeb;
    private void closeSite(){
        if(siteRoot!=null)container.removeView(siteRoot);
        if(siteWeb!=null){siteWeb.stopLoading();siteWeb.destroy();}
        siteRoot=null;siteWeb=null;
        applyBars(barsDark,false);
    }
    private void siteBack(){
        if(siteWeb!=null&&siteWeb.canGoBack()){siteWeb.goBack();return;}
        closeSite();
    }
    private void openSite(final String rawUrl,String title){
        Uri u=Uri.parse(rawUrl==null?"":rawUrl);
        if(!isSafeWebUri(u)){
            external(u);return;
        }
        if(siteRoot!=null&&siteWeb!=null){
            siteCurrentUrl=rawUrl;
            if(title!=null&&title.trim().length()>0&&siteTitleView!=null){
                String clean=title.trim();siteTitleView.setText(clean.length()>48?clean.substring(0,48):clean);
            }
            siteWeb.loadUrl(rawUrl);
            return;
        }
        applyBars(barsDark,true);
        final boolean dark=barsDark;
        final int dp=(int)(getResources().getDisplayMetrics().density+0.5f);
        final int barBg=dark?0xff18211d:0xfffffdf7;
        final int ink=dark?0xfff1f4ec:0xff17231f;
        final int muted=dark?0xff9ba9a1:0xff758079;
        final int pillBg=dark?0xff203a31:0xffe3efe9;
        final int pillInk=dark?0xff94e1c6:0xff17624e;
        siteCurrentUrl=rawUrl;

        siteRoot=new android.widget.FrameLayout(this);
        siteRoot.setBackgroundColor(dark?0xff141a17:0xffffffff);
        android.widget.LinearLayout col=new android.widget.LinearLayout(this);
        col.setOrientation(android.widget.LinearLayout.VERTICAL);

        android.widget.LinearLayout bar=new android.widget.LinearLayout(this);
        bar.setOrientation(android.widget.LinearLayout.HORIZONTAL);
        bar.setGravity(android.view.Gravity.CENTER_VERTICAL);
        bar.setPadding(10*dp,7*dp,10*dp,8*dp);
        bar.setBackgroundColor(barBg);

        android.widget.Button back=siteButton("‹ 返回",pillBg,pillInk,dp);
        back.setContentDescription("网页后退或返回应用");
        back.setOnClickListener(v->siteBack());
        bar.addView(back);

        android.widget.LinearLayout titles=new android.widget.LinearLayout(this);
        titles.setOrientation(android.widget.LinearLayout.VERTICAL);
        titles.setPadding(10*dp,0,8*dp,0);
        siteTitleView=new android.widget.TextView(this);
        siteTitleView.setText(title==null||title.isEmpty()?"校园服务":title);
        siteTitleView.setTextSize(14.5f);siteTitleView.setTextColor(ink);
        siteTitleView.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        siteTitleView.setSingleLine(true);siteTitleView.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titles.addView(siteTitleView);
        siteSubView=new android.widget.TextView(this);
        siteSubView.setText(u.getHost());siteSubView.setTextSize(10f);siteSubView.setTextColor(muted);
        siteSubView.setSingleLine(true);siteSubView.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titles.addView(siteSubView);
        bar.addView(titles,new android.widget.LinearLayout.LayoutParams(0,android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,1));

        android.widget.Button refreshBtn=siteButton("刷新",dark?0xff222e29:0xfff4efe4,ink,dp);
        refreshBtn.setPadding(8*dp,0,8*dp,0);
        refreshBtn.setOnClickListener(v->{if(siteWeb!=null){if(siteErrorBar!=null)siteErrorBar.setVisibility(View.GONE);siteWeb.reload();}});
        bar.addView(refreshBtn,new android.widget.LinearLayout.LayoutParams(android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,36*dp));

        android.widget.Button browserBtn=siteButton("浏览器",pillBg,pillInk,dp);
        browserBtn.setPadding(8*dp,0,8*dp,0);
        browserBtn.setOnClickListener(v->external(Uri.parse(siteCurrentUrl==null?rawUrl:siteCurrentUrl)));
        android.widget.LinearLayout.LayoutParams browserLp=new android.widget.LinearLayout.LayoutParams(android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,36*dp);
        browserLp.setMargins(6*dp,0,0,0);
        bar.addView(browserBtn,browserLp);

        android.widget.Button closeBtn=siteButton("×",dark?0xff222e29:0xfff4efe4,ink,dp);
        closeBtn.setTextSize(17);closeBtn.setContentDescription("关闭官网窗口");
        closeBtn.setPadding(0,0,0,0);
        android.widget.LinearLayout.LayoutParams closeLp=new android.widget.LinearLayout.LayoutParams(34*dp,36*dp);
        closeLp.setMargins(6*dp,0,0,0);
        bar.addView(closeBtn,closeLp);
        closeBtn.setOnClickListener(v->closeSite());
        col.addView(bar,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.MATCH_PARENT,android.widget.LinearLayout.LayoutParams.WRAP_CONTENT));

        siteProgress=new android.widget.ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        siteProgress.setMax(100);siteProgress.setProgress(8);
        try{
            siteProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(0xff1a7f64));
            siteProgress.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(0x00000000));
        }catch(Exception ignored){}
        siteProgress.setVisibility(View.GONE);
        col.addView(siteProgress,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.MATCH_PARENT,3*dp));

        siteErrorBar=new android.widget.LinearLayout(this);
        siteErrorBar.setOrientation(android.widget.LinearLayout.HORIZONTAL);
        siteErrorBar.setGravity(android.view.Gravity.CENTER_VERTICAL);
        siteErrorBar.setPadding(12*dp,8*dp,12*dp,8*dp);
        siteErrorBar.setBackgroundColor(0xfffff0e6);
        siteErrorText=new android.widget.TextView(this);
        siteErrorText.setTextSize(12);siteErrorText.setTextColor(0xff9c4325);
        siteErrorBar.addView(siteErrorText,new android.widget.LinearLayout.LayoutParams(0,android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,1));
        android.widget.Button retry=siteButton("重试",pillBg,pillInk,dp);
        retry.setOnClickListener(v->{siteErrorBar.setVisibility(View.GONE);if(siteWeb!=null)siteWeb.reload();});
        siteErrorBar.addView(retry,new android.widget.LinearLayout.LayoutParams(android.widget.LinearLayout.LayoutParams.WRAP_CONTENT,32*dp));
        siteErrorBar.setVisibility(View.GONE);
        col.addView(siteErrorBar);

        final WebView w=new WebView(this);siteWeb=w;
        w.setBackgroundColor(dark?0xff141a17:0xffffffff);
        WebSettings ws=w.getSettings();
        ws.setJavaScriptEnabled(true);ws.setDomStorageEnabled(true);ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(false);ws.setAllowContentAccess(false);
        String baseUa=WebSettings.getDefaultUserAgent(this);
        ws.setUserAgentString(baseUa.replace("Version/4.0 ",""));
        ws.setJavaScriptCanOpenWindowsAutomatically(true);ws.setLoadsImagesAutomatically(true);
        ws.setSupportMultipleWindows(false);
        ws.setUseWideViewPort(true);ws.setLoadWithOverviewMode(true);
        ws.setBuiltInZoomControls(true);ws.setDisplayZoomControls(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w,true);
        w.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri x=req.getUrl();String scheme=x.getScheme()==null?"":x.getScheme().toLowerCase(Locale.ROOT);
                if(scheme.equals("http")||scheme.equals("https")){
                    String host=x.getHost()==null?"":x.getHost().toLowerCase(Locale.ROOT);
                    // 腾讯企业邮箱 SSO 回调初始常为 http://m.exmail.qq.com/...，能拦截时直接本地升级为 HTTPS，避免票据参数走明文网络
                    if(scheme.equals("http")&&(host.equals("exmail.qq.com")||host.endsWith(".exmail.qq.com"))){
                        StringBuilder su=new StringBuilder("https://").append(host);
                        int port=x.getPort();
                        if(port!=-1&&port!=80)su.append(':').append(port);
                        String path=x.getEncodedPath();
                        su.append(path==null||path.isEmpty()?"/":path);
                        if(x.getEncodedQuery()!=null)su.append('?').append(x.getEncodedQuery());
                        if(x.getEncodedFragment()!=null)su.append('#').append(x.getEncodedFragment());
                        siteCurrentUrl=su.toString();
                        v.loadUrl(su.toString());
                        return true;
                    }
                    if(isDownloadUrl(x)){doDownload(x.toString(),null,null,null);return true;}
                    siteCurrentUrl=x.toString();return false;
                }
                handleSpecialScheme(x);return true;
            }
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap favicon){
                if(siteWeb!=v)return;
                siteCurrentUrl=url;
                if(siteErrorBar!=null)siteErrorBar.setVisibility(View.GONE);
                if(siteProgress!=null){siteProgress.setProgress(10);siteProgress.setVisibility(View.VISIBLE);}
                if(siteSubView!=null){Uri pu=Uri.parse(url);siteSubView.setText(pu.getHost()==null?"加载中…":pu.getHost());}
            }
            @Override public void onPageFinished(WebView v,String url){
                if(siteWeb!=v)return;
                siteCurrentUrl=url;
                if(siteProgress!=null)siteProgress.setVisibility(View.GONE);
                if(url!=null&&url.contains("authserver.nuist.edu.cn/authserver/")){
                    v.evaluateJavascript(AUTH_PAGE_FIX_JS,null);
                    v.postDelayed(()->{if(siteWeb!=null)siteWeb.evaluateJavascript(AUTH_PAGE_FIX_JS,null);},700);
                }
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError error){
                if(req.isForMainFrame()&&siteWeb==v){
                    if(siteProgress!=null)siteProgress.setVisibility(View.GONE);
                    if(siteErrorText!=null)siteErrorText.setText("网页加载异常（错误码 "+error.getErrorCode()+"），可重试或用浏览器打开");
                    if(siteErrorBar!=null)siteErrorBar.setVisibility(View.VISIBLE);
                }
            }
        });
        w.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView view,int progress){
                if(siteProgress==null||siteWeb!=view)return;
                siteProgress.setProgress(progress);
                siteProgress.setVisibility(progress>=100?View.GONE:View.VISIBLE);
            }
            @Override public void onReceivedTitle(WebView view,String title){
                if(siteTitleView!=null&&title!=null&&title.trim().length()>0){
                    String clean=title.trim();
                    siteTitleView.setText(clean.length()>48?clean.substring(0,48):clean);
                }
            }
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(upload!=null)upload.onReceiveValue(null);
                upload=cb;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try{startActivityForResult(pick,PICK);return true;}
                catch(Exception e){upload=null;return false;}
            }
        });
        w.setDownloadListener((url,ua,contentDisposition,mimetype,length)->doDownload(url,contentDisposition,mimetype,null));
        col.addView(w,new android.widget.LinearLayout.LayoutParams(
            android.widget.LinearLayout.LayoutParams.MATCH_PARENT,0,1));
        siteRoot.addView(col,new android.widget.FrameLayout.LayoutParams(
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT));
        container.addView(siteRoot,new android.widget.FrameLayout.LayoutParams(
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT,
            android.widget.FrameLayout.LayoutParams.MATCH_PARENT));
        container.bringChildToFront(siteRoot);
        siteRoot.setAlpha(0f);siteRoot.animate().alpha(1f).setDuration(140).start();
        java.util.Map<String,String> hdrs=new java.util.HashMap<>();
        hdrs.put("Accept-Language","zh-CN,zh;q=0.9");
        w.loadUrl(rawUrl,hdrs);
    }
    private void handleSpecialScheme(Uri x){
        if(x==null)return;
        String s=x.getScheme()==null?"":x.getScheme().toLowerCase(Locale.ROOT);
        if(s.equals("tel")||s.equals("mailto")||s.equals("sms")){external(x);return;}
        try{
            Intent it;
            if(s.equals("intent")){it=Intent.parseUri(x.toString(),Intent.URI_INTENT_SCHEME);it.addCategory(Intent.CATEGORY_BROWSABLE);it.setComponent(null);it.setSelector(null);}
            else if(s.equals("market")){it=new Intent(Intent.ACTION_VIEW,x);}
            else{Toast.makeText(this,"请通过对应 App 打开此链接",0).show();return;}
            if(getPackageManager().resolveActivity(it,0)!=null){startActivity(it);return;}
        }catch(Exception ignored){}
        Toast.makeText(this,"未找到可处理该链接的应用",0).show();
    }
    private volatile long lastDownloadIdSeq=0;
    private void doDownload(String url,String contentDisposition,String mime,String preferredName){
        Uri u=Uri.parse(url==null?"":url);
        if(!isSafeWebUri(u)){Toast.makeText(this,"下载地址无效",0).show();return;}
        String raw=(preferredName!=null&&!preferredName.trim().isEmpty())?preferredName:URLUtil.guessFileName(url,contentDisposition,mime);
        String safe=raw.replaceAll("[\\\\/:*?\"<>|\\r\\n]","_").replaceAll("^\\.+","").trim();
        if(safe.isEmpty())safe="campus-file";
        if(safe.length()>110)safe=safe.substring(0,110);
        String mimeGuess=mime;
        if(mimeGuess==null||mimeGuess.isEmpty()){
            mimeGuess=android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(
                android.webkit.MimeTypeMap.getFileExtensionFromUrl(url==null?"":url).toLowerCase(Locale.ROOT));
        }
        final String finalName=safe;
        final String finalMime=(mimeGuess!=null&&!mimeGuess.isEmpty())?mimeGuess:"application/octet-stream";
        final String cookieHdr;
        String ck=null;
        try{ck=CookieManager.getInstance().getCookie(url);}catch(Exception ignored){}
        cookieHdr=ck;
        Toast.makeText(this,"开始下载「"+finalName+"」…",Toast.LENGTH_SHORT).show();
        fetchPool.execute(()->{
            try{
                Uri savedUri=null;
                String shownName=finalName;
                if(Build.VERSION.SDK_INT>=29){
                    android.content.ContentValues cv=new android.content.ContentValues();
                    cv.put(android.provider.MediaStore.Downloads.DISPLAY_NAME,finalName);
                    cv.put(android.provider.MediaStore.Downloads.MIME_TYPE,finalMime);
                    cv.put(android.provider.MediaStore.Downloads.RELATIVE_PATH,android.os.Environment.DIRECTORY_DOWNLOADS);
                    cv.put(android.provider.MediaStore.Downloads.IS_PENDING,1);
                    savedUri=getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,cv);
                    if(savedUri==null)throw new IOException("无法创建下载文件");
                    try{
                        writeHttpToStream(url,cookieHdr,getContentResolver().openOutputStream(savedUri));
                        cv.clear();cv.put(android.provider.MediaStore.Downloads.IS_PENDING,0);
                        getContentResolver().update(savedUri,cv,null,null);
                    }catch(Exception ex){
                        getContentResolver().delete(savedUri,null,null);
                        throw ex;
                    }
                }else{
                    java.io.File dir=getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS);
                    if(dir==null)dir=getFilesDir();
                    java.io.File outFile=new java.io.File(dir,finalName);
                    try(java.io.FileOutputStream fos=new java.io.FileOutputStream(outFile)){writeHttpToStream(url,cookieHdr,fos);}
                    try{android.media.MediaScannerConnection.scanFile(this,new String[]{outFile.getAbsolutePath()},new String[]{finalMime},null);}catch(Exception ignored){}
                }
                final Uri openUri=savedUri;
                runOnUiThread(()->{
                    Toast.makeText(this,"下载完成："+finalName+"（已保存到「下载」文件夹）",Toast.LENGTH_LONG).show();
                    try{
                        NotificationManager nm=getSystemService(NotificationManager.class);
                        if(nm!=null&&nm.areNotificationsEnabled()){
                            Intent view=new Intent(Intent.ACTION_VIEW,openUri).setDataAndType(openUri,finalMime)
                                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);
                            PendingIntent pi=PendingIntent.getActivity(this,(int)(++lastDownloadIdSeq)+6000,view,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
                            Notification n=new Notification.Builder(this,"campus")
                                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                                .setContentTitle("下载完成 · 信大校园")
                                .setContentText(finalName+" · 点击查看")
                                .setAutoCancel(true).setContentIntent(pi).build();
                            nm.notify((int)(System.currentTimeMillis()%1000000)+20000,n);
                        }
                    }catch(Exception ignored){}
                });
            }catch(Exception e){
                android.util.Log.w("CampusDownload","download failed: "+e.getMessage());
                runOnUiThread(()->Toast.makeText(MainActivity.this,"下载失败（"+(e.getMessage()==null?"网络异常":e.getMessage())+"），可点工具栏「浏览器」打开下载",Toast.LENGTH_LONG).show());
            }
        });
    }
    private void writeHttpToStream(String url,String cookie,OutputStream out)throws IOException{
        if(out==null)throw new IOException("输出流不可用");
        java.net.HttpURLConnection c=null;
        try{
            String cur=url;
            for(int hop=0;hop<5;hop++){
                java.net.URL u=new java.net.URL(cur);
                c=(java.net.HttpURLConnection)u.openConnection();
                c.setConnectTimeout(12000);c.setReadTimeout(30000);c.setInstanceFollowRedirects(false);
                c.setRequestProperty("User-Agent",WebSettings.getDefaultUserAgent(this));
                if(cookie!=null&&!cookie.isEmpty())c.setRequestProperty("Cookie",cookie);
                if(siteCurrentUrl!=null&&siteCurrentUrl.startsWith("http"))c.setRequestProperty("Referer",siteCurrentUrl);
                int code=c.getResponseCode();
                if(code>=300&&code<400){
                    String loc=c.getHeaderField("Location");
                    c.disconnect();c=null;
                    if(loc==null)throw new IOException("重定向地址为空");
                    cur=new java.net.URL(u,loc).toString();
                    Uri check=Uri.parse(cur);
                    if(!isSafeWebUri(check))throw new IOException("不安全的重定向地址");
                    continue;
                }
                if(code<200||code>=300)throw new IOException("HTTP "+code);
                try(java.io.InputStream in=c.getInputStream()){
                    byte[] buf=new byte[16384];long total=0;int n;
                    while((n=in.read(buf))!=-1){
                        total+=n;
                        if(total>50L*1024L*1024L)throw new IOException("文件超过 50MB 上限");
                        out.write(buf,0,n);
                    }
                    out.flush();
                }
                return;
            }
            throw new IOException("重定向次数过多");
        }finally{if(c!=null)c.disconnect();}
    }
    private void readSchool(){
        if(reader!=null)return;
        final WebView page=new WebView(this);
        reader=page;
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setAllowFileAccess(false);
        page.getSettings().setAllowContentAccess(false);
        page.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){return true;}
            @Override public void onPageFinished(WebView v,String link){
                if(reader==v && link.equals("https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do"))pollPage(v);
            }
        });
        page.loadUrl("https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do");
        web.postDelayed(()->calendarResult(page,"null"),20000);
    }
    private void pollPage(WebView v){
        if(reader!=v)return;
        v.evaluateJavascript(CAL_READER_JS,s->{
            if(s!=null&&s.length()<50000&&s.contains("第二学期")&&s.indexOf("1st")!=s.lastIndexOf("1st"))calendarResult(v,s);
            else web.postDelayed(()->pollPage(v),500);
        });
    }
    private int lastContainerBg=-1, lastWebBg=-1;
    private void applyBars(boolean dark,boolean siteSurface){
        barsDark=dark;
        if(container==null)return;
        int bg=dark?0xff101512:0xfff4f0e6;
        if(lastContainerBg!=bg){container.setBackgroundColor(bg);lastContainerBg=bg;}
        Window win=getWindow();
        int statusColor=siteSurface?(dark?0xff18211d:0xfffffdf7):bg;
        if(win.getStatusBarColor()!=statusColor)win.setStatusBarColor(statusColor);
        if(win.getNavigationBarColor()!=bg)win.setNavigationBarColor(bg);
        int lightMask=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        int current=win.getDecorView().getSystemUiVisibility();
        int desired=(current&~lightMask)|(dark?0:lightMask);
        if(current!=desired)win.getDecorView().setSystemUiVisibility(desired);
        if(Build.VERSION.SDK_INT>=30&&win.getInsetsController()!=null){
            int mask=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if((win.getInsetsController().getSystemBarsAppearance()&mask)!=(dark?0:mask))
                win.getInsetsController().setSystemBarsAppearance(dark?0:mask,mask);
        }
        if(web!=null&&lastWebBg!=bg){web.setBackgroundColor(bg);lastWebBg=bg;}
    }
    private void captureRouteIntent(Intent intent){
        if(intent==null)return;
        String route=intent.getStringExtra("route");
        if(route==null||route.length()>300)return;
        if(route.startsWith("schedule:")||route.startsWith("panel:")||route.startsWith("parcel:")||route.startsWith("notice:")){
            pendingRoute.set(route);
            intent.removeExtra("route");
        }
    }
    private android.widget.Button siteButton(String label,int bg,int fg,int dp){
        android.widget.Button b=new android.widget.Button(this);
        b.setText(label);b.setTextSize(12.5f);b.setAllCaps(false);
        b.setTextColor(fg);b.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        b.setBackground(roundBg(bg,12*dp));
        b.setPadding(10*dp,0,10*dp,0);
        b.setMinHeight(0);b.setMinimumHeight(0);b.setMinWidth(0);b.setMinimumWidth(0);
        return b;
    }
    public final class Bridge {
        @JavascriptInterface public void calendar(){runOnUiThread(()->readSchool());}
        @JavascriptInterface public boolean copyWaybill(String number){
            if(number==null||number.length()>100||number.trim().isEmpty())return false;
            try{
                ClipData clip=ClipData.newPlainText("运单号",number);
                PersistableBundle flags=new PersistableBundle();
                flags.putBoolean("android.content.extra.IS_SENSITIVE",true);
                clip.getDescription().setExtras(flags);
                getSystemService(ClipboardManager.class).setPrimaryClip(clip);
                return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public String parcelOptions(){
            Context c=MainActivity.this;
            SharedPreferences p=ParcelListener.prefs(c);
            try{
                return new JSONObject().put("access",ParcelListener.access(c)).put("enabled",p.getBoolean("enabled",false))
                    .put("sms",p.getBoolean("sms",false)).put("arrival",p.getBoolean("arrival",true))
                    .put("post",getSystemService(NotificationManager.class).areNotificationsEnabled()).toString();
            }catch(Exception ignored){return "{}";}
        }
        @JavascriptInterface public void setParcelOptions(boolean enabled,boolean sms,boolean arrival){
            ParcelListener.prefs(MainActivity.this).edit().putBoolean("arrival",arrival).apply();
            ParcelListener.configure(MainActivity.this,enabled,sms);
        }
        @JavascriptInterface public void parcelSettings(boolean post){
            runOnUiThread(()->{
                Intent intent=new Intent(post?android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS:android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
                if(post)intent.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName());
                try{startActivity(intent);}catch(Exception ignored){startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS));}
            });
        }
        @JavascriptInterface public String parcelEvents(){return ParcelListener.pending(MainActivity.this,null);}
        @JavascriptInterface public void parcelAck(String ids){ParcelListener.pending(MainActivity.this,ids);}
        @JavascriptInterface public boolean goParcels(){return openParcels.getAndSet(false);}
        @JavascriptInterface public String systemTheme(){
            boolean night=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
            return night?"dark":"light";
        }
        @JavascriptInterface public void setSystemBars(final boolean dark){
            runOnUiThread(()->applyBars(dark,siteRoot!=null));
        }
        @JavascriptInterface public String consumeRoute(){return pendingRoute.getAndSet("");}
        @JavascriptInterface public void shareText(final String title,final String text){
            if(text==null||text.trim().isEmpty()||text.length()>4000)return;
            final String subject=(title==null||title.trim().isEmpty())?"信大校园":title.substring(0,Math.min(80,title.length()));
            runOnUiThread(()->{
                try{
                    Intent send=new Intent(Intent.ACTION_SEND).setType("text/plain")
                        .putExtra(Intent.EXTRA_SUBJECT,subject).putExtra(Intent.EXTRA_TEXT,text);
                    startActivity(Intent.createChooser(send,"分享通知"));
                }catch(Exception e){Toast.makeText(MainActivity.this,"未找到可分享的应用",0).show();}
            });
        }
        @JavascriptInterface public boolean openSite(String url,String title){
            try{
                Uri u=Uri.parse(url==null?"":url);
                if(!isSafeWebUri(u))return false;
                if(isDownloadUrl(u)){
                    runOnUiThread(()->doDownload(url,null,null,null));
                    return true;
                }
                final String safeUrl=u.toString();
                final String safeTitle=title==null?"":(title.length()>80?title.substring(0,80):title);
                runOnUiThread(()->MainActivity.this.openSite(safeUrl,safeTitle));
                return true;
            }catch(Exception e){return false;}
        }
        /**
         * 异步读取学校公告等公开网页；仅供主 WebView 调用，限制在公告栏 HTTPS 主机。
         * 网络请求在后台线程池执行，结果通过 window.__nativeFetch(token) 回调，
         * 绝不能在 JS 线程上同步等网络，否则弱网/超时会冻结整个界面并触发 ANR。
         */
        @JavascriptInterface public void fetchTextAsync(final String url, final String token){
            if(token==null||token.length()>80)return;
            final String target=url==null?"":url;
            final String key=token;
            fetchPool.execute(() -> {
                String text=fetchBulletinBlocking(target);
                fetchResults.put(key,text==null?"":text);
                runOnUiThread(() -> {
                    if(web!=null)web.evaluateJavascript("window.__nativeFetch&&window.__nativeFetch("+JSONObject.quote(key)+")",null);
                });
            });
        }
        @JavascriptInterface public String fetchTextResult(String token){
            if(token==null)return "";
            String text=fetchResults.remove(token);
            return text==null?"":text;
        }
        @JavascriptInterface public boolean downloadFile(String url,String name){
            try{
                Uri u=Uri.parse(url==null?"":url);
                if(!isSafeWebUri(u))return false;
                final String safeName=(name==null||name.trim().isEmpty())?null:name.substring(0,Math.min(110,name.length()));
                runOnUiThread(()->doDownload(url,null,null,safeName));
                return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public boolean openMarket(String pkg){
            if(pkg==null||!apps.contains(pkg))return false;
            try{
                final Intent mi=new Intent(Intent.ACTION_VIEW,Uri.parse("market://details?id="+pkg)).addCategory(Intent.CATEGORY_BROWSABLE);
                if(getPackageManager().resolveActivity(mi,0)==null)return false;
                runOnUiThread(()->{try{startActivity(mi);}catch(Exception ignored){}});
                return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public String installedApps(){
            StringBuilder sb=new StringBuilder();
            for(String p:apps){
                try{if(getPackageManager().getLaunchIntentForPackage(p)!=null){if(sb.length()>0)sb.append(' ');sb.append(p);}}catch(Exception ignored){}
            }
            return sb.toString();
        }
        @JavascriptInterface public boolean launch(String pkg){
            if(!apps.contains(pkg))return false;
            try{
                Intent i=getPackageManager().getLaunchIntentForPackage(pkg);
                if(i==null)return false;
                startActivity(i);return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public void notifyAccess(){
            runOnUiThread(()->{
                if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},11);
            });
        }
        // —— 教务一键导入主桥（仅启动/读取结果/关闭）——
        @JavascriptInterface public String eduError(){
            String out=eduError;eduError="";return out;
        }
        @JavascriptInterface public void eduStart(){runOnUiThread(()->openEdu());}
        @JavascriptInterface public void eduClose(){runOnUiThread(()->closeEdu("已取消教务导入"));}
        @JavascriptInterface public String eduResult(){
            String out=eduPending;eduPending="";return out;
        }
        @JavascriptInterface public void schedule(String raw){
            ReminderScheduler.apply(MainActivity.this,raw);
        }
        /** 清空本地数据时同时退出教务 WebView 登录态、清掉通知监听缓存和系统闹钟。 */
        @JavascriptInterface public void clearWebData(){
            try{CookieManager cm=CookieManager.getInstance();cm.removeAllCookies(null);cm.flush();}catch(Exception ignored){}
            try{WebStorage.getInstance().deleteAllData();}catch(Exception ignored){}
            try{ParcelListener.reset(MainActivity.this);}catch(Exception ignored){}
            try{ReminderScheduler.clear(MainActivity.this);}catch(Exception ignored){}
            runOnUiThread(()->{
                try{if(web!=null){web.clearCache(true);web.clearHistory();}}catch(Exception ignored){}
            });
        }
        /** 通过系统文件选择器保存文本（备份 JSON / 课表 ICS）。 */
        @JavascriptInterface public void saveTextFile(final String name,final String mime,final String content){
            if(content==null||content.length()>3000000){
                runOnUiThread(()->Toast.makeText(MainActivity.this,"导出内容过大",0).show());
                return;
            }
            final String safe=(name==null||name.trim().isEmpty())?"信大校园-导出.txt":name.replaceAll("[\\\\/:*?\"<>|]","_");
            final String safeMime=(mime==null||mime.trim().isEmpty())?"text/plain":mime;
            runOnUiThread(()->{
                pendingSaveText=content;pendingSaveMime=safeMime;
                Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(safeMime).putExtra(Intent.EXTRA_TITLE,safe);
                try{startActivityForResult(save,SAVE_TEXT);}
                catch(Exception e){pendingSaveText=null;Toast.makeText(MainActivity.this,"无法打开保存位置",0).show();}
            });
        }
    }
    // 与 glass-timetable JiaowuImportScreen 的 NativeBridge 同签名；只挂载在教务覆盖窗口上。
    public final class SgBridge {
        @JavascriptInterface public void showToast(String message){
            final String m=message==null?"":message;
            runOnUiThread(()->{
                Toast.makeText(MainActivity.this,m,0).show();
                if(eduStatus!=null){
                    eduStatus.setText(m);
                    eduStatus.setTextColor(m!=null&&m.startsWith("成功")?0xff17624e:0xff66736c);
                }
            });
        }
        @JavascriptInterface public void notifyTaskCompletion(){
            runOnUiThread(()->{
                if(eduCourses==null||eduCourses.isEmpty()||"[]".equals(eduCourses)){
                    String m="未获取到课程，请确认已登录并在教务页面打开课表后，再点底部「一键导入」";
                    Toast.makeText(MainActivity.this,m,0).show();
                    if(eduStatus!=null)eduStatus.setText(m);
                    return;
                }
                try{
                    JSONObject payload=new JSONObject();
                    payload.put("courses",new JSONArray(eduCourses));
                    payload.put("slots",eduSlots==null||eduSlots.isEmpty()?new JSONArray():new JSONArray(eduSlots));
                    if(eduTermStart!=null&&!eduTermStart.isEmpty())payload.put("termStart",eduTermStart);
                    String json=payload.toString();
                    eduPending=json;eduError="";
                    closeEdu(null);
                    if(web!=null)web.evaluateJavascript(
                        "window.__onEduResult&&window.__onEduResult("+JSONObject.quote(json)+")",null);
                }catch(Exception e){
                    Toast.makeText(MainActivity.this,"课程数据整理失败："+e.getMessage(),0).show();
                }
            });
        }
        @JavascriptInterface public void showAlert(int id,String title,String message,String button){
            final String t=title==null?"":title;
            final String m=message==null?"":message;
            final String b=button==null||button.isEmpty()?"确定":button;
            final WebView target=eduWeb;
            runOnUiThread(()->{
                if(target==null||target!=eduWeb)return;
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle(t).setMessage(m)
                    .setPositiveButton(b,(d,w)->sgResolve(target,id,"true"))
                    .setNegativeButton("取消",(d,w)->sgResolve(target,id,"false"))
                    .setOnCancelListener(d->sgResolve(target,id,"false"))
                    .show();
            });
        }
        @JavascriptInterface public void showPrompt(int id,String title,String message,String defaultValue){
            final String t=title==null?"":title;
            final String m=message==null?"":message;
            final String dv=defaultValue==null?"":defaultValue;
            final WebView target=eduWeb;
            runOnUiThread(()->{
                if(target==null||target!=eduWeb)return;
                final android.widget.EditText input=new android.widget.EditText(MainActivity.this);
                input.setText(dv);
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle(t).setMessage(m).setView(input)
                    .setPositiveButton("确定",(d,w)->sgResolve(target,id,JSONObject.quote(input.getText().toString())))
                    .setNegativeButton("取消",(d,w)->sgResolve(target,id,"null"))
                    .setOnCancelListener(d->sgResolve(target,id,"null"))
                    .show();
            });
        }
        @JavascriptInterface public void showSingleSelection(int id,String title,String options,int defaultIndex){
            final List<String> opts=new ArrayList<>();
            try{JSONArray a=new JSONArray(options==null?"[]":options);
                for(int i=0;i<a.length();i++)opts.add(a.optString(i));
            }catch(Exception e){}
            if(opts.isEmpty()){runOnUiThread(()->sgResolve(eduWeb,id,"null"));return;}
            int idx=defaultIndex>=0&&defaultIndex<opts.size()?defaultIndex:0;
            final int def=idx;
            final String t=title==null?"请选择":title;
            final WebView target=eduWeb;
            runOnUiThread(()->{
                if(target==null||target!=eduWeb)return;
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle(t)
                    .setSingleChoiceItems(opts.toArray(new String[0]),def,(d,w)->{
                        sgResolve(target,id,String.valueOf(w));
                        d.dismiss();
                    })
                    .setOnCancelListener(d->sgResolve(target,id,"null"))
                    .show();
            });
        }
        @JavascriptInterface public void saveCourseConfig(int id,String json){
            try{
                JSONObject obj=new JSONObject(json==null?"{}":json);
                String start=obj.optString("semesterStartDate","");
                if(start.matches("\\d{4}-\\d{2}-\\d{2}"))eduTermStart=start;
            }catch(Exception ignored){}
            runOnUiThread(()->sgResolve(eduWeb,id,"true"));
        }
        @JavascriptInterface public void savePresetTimeSlots(int id,String json){
            try{
                JSONArray arr=new JSONArray(json==null?"[]":json);
                if(arr.length()>0)eduSlots=json;
            }catch(Exception ignored){}
            runOnUiThread(()->sgResolve(eduWeb,id,eduSlots.isEmpty()?"false":"true"));
        }
        @JavascriptInterface public void saveComboSchedule(int id,String json){
            runOnUiThread(()->sgResolve(eduWeb,id,"false"));
        }
        @JavascriptInterface public void saveImportedCourses(int id,String json){
            try{
                JSONArray arr=new JSONArray(json==null?"[]":json);
                if(arr.length()>0){eduCourses=json;runOnUiThread(()->sgResolve(eduWeb,id,"true"));}
                else{
                    runOnUiThread(()->{
                        sgResolve(eduWeb,id,"false");
                        Toast.makeText(MainActivity.this,"未识别到课程，请确认已登录并停留在课表页面",0).show();
                    });
                }
            }catch(Exception e){runOnUiThread(()->sgResolve(eduWeb,id,"false"));}
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
        if(code==PICK&&upload!=null){
            upload.onReceiveValue(uri==null?null:new Uri[]{uri});upload=null;
        }
        if(code==SAVE&&uri!=null){
            try(InputStream in=getAssets().open("courses.xlsx");OutputStream out=getContentResolver().openOutputStream(uri)){
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))>0)out.write(buf,0,n);
                android.widget.Toast.makeText(this,"模板已保存",0).show();
            }catch(Exception ex){android.widget.Toast.makeText(this,"保存失败",0).show();}
        }
        if(code==SAVE_TEXT){
            String text=pendingSaveText;
            pendingSaveText=null;pendingSaveMime=null;
            if(uri!=null&&text!=null){
                try(OutputStream out=getContentResolver().openOutputStream(uri)){
                    out.write(text.getBytes(StandardCharsets.UTF_8));
                    android.widget.Toast.makeText(this,"已保存",0).show();
                }catch(Exception ex){android.widget.Toast.makeText(this,"保存失败",0).show();}
            }
        }
    }
    private final java.util.concurrent.atomic.AtomicBoolean openParcels=new java.util.concurrent.atomic.AtomicBoolean();
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        setIntent(intent);
        if("life.nuistcampus.app.PARCELS".equals(intent.getAction()))openParcels.set(true);
        captureRouteIntent(intent);
    }
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        openParcels.set("life.nuistcampus.app.PARCELS".equals(getIntent().getAction()));
        captureRouteIntent(getIntent());
        ReminderScheduler.ensureChannel(this);
        if((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE)!=0)WebView.setWebContentsDebuggingEnabled(true);
        try{web=new WebView(this);}
        catch(RuntimeException unavailable){startupProblem("SYSTEM");return;}
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        container=new android.widget.FrameLayout(this);
        container.addView(web);
        setContentView(container);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            container.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets s=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(s.left,s.top,s.right,s.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        boolean night=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
        barsDark=night;
        web.setBackgroundColor(night?0xff101512:0xfff4f0e6);
        applyBars(night,false);
        captureRouteIntent(getIntent());
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(),"Connect");
        web.setWebViewClient(new WebViewClient(){
            @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError error){
                if(req.isForMainFrame()) startupProblem("PAGE " + error.getErrorCode());
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail){
                container.removeView(v);
                v.destroy();
                web=null;
                startupProblem("WEB");
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                if(u.toString().equals(origin+"/"))return false;
                if(u.toString().equals(origin+"/courses.xlsx"))template();
                else if(req.isForMainFrame()){
                    if(isSafeWebUri(u)){final String target=u.toString();runOnUiThread(()->openSite(target,""));}
                    else external(u);
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                Uri u=req.getUrl();
                if(u.toString().startsWith(origin+"/")){
                    String path=u.getPath().substring(1);
                    if(path.isEmpty())path="index.html";
                    if(!path.contains("..")&&path.matches("[A-Za-z0-9_./-]+")){
                        String ext=path.substring(path.lastIndexOf('.')+1);
                        String type=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                        if(ext.equals("html"))type="text/html";
                        if(ext.equals("css"))type="text/css";
                        if(ext.equals("js"))type="application/javascript";
                        if(ext.equals("svg"))type="image/svg+xml";
                        if(ext.equals("webmanifest"))type="application/manifest+json";
                        try{return new WebResourceResponse(type,"UTF-8",getAssets().open(path));}catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","utf-8",404,"Not found",null,null);
            }
        });
        web.setDownloadListener((url,user,disp,mime,length)->{if(url.equals(origin+"/courses.xlsx"))template();});
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(upload!=null)upload.onReceiveValue(null);
                upload=cb;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                try{startActivityForResult(pick,PICK);return true;}
                catch(Exception e){upload=null;return false;}
            }
        });
        web.loadUrl(origin+"/");
    }
    private void startupProblem(String code){
        if(isFinishing()||isDestroyed())return;
        new AlertDialog.Builder(this).setTitle("信大校园暂时无法打开")
            .setMessage("请重试，或更新系统 WebView 后再打开。请保留应用数据。\\n"+code)
            .setPositiveButton("重新打开",(dialog, which)->recreate())
            .setNegativeButton("退出",(dialog, which)->finish()).setCancelable(false).show();
    }
    void template(){
        Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
          .setType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").putExtra(Intent.EXTRA_TITLE,"信大校园课表.xlsx");
        startActivityForResult(save,SAVE);
    }
    @Override public void onBackPressed(){
        if(siteWeb!=null){siteBack();return;}
        if(eduWeb!=null){closeEdu("已取消教务导入");return;}
        if(web==null){finish();return;}
        web.evaluateJavascript("Boolean(window.goBack&&window.goBack())",v->{if(!"true".equals(v))moveTaskToBack(true);});
    }
    @Override protected void onPause(){if(web!=null)web.onPause();if(eduWeb!=null)eduWeb.onPause();if(siteWeb!=null)siteWeb.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();if(eduWeb!=null)eduWeb.onResume();if(siteWeb!=null)siteWeb.onResume();applyBars(barsDark,siteRoot!=null);}
}
