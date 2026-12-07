package pk.raahasaan.mobile;
import android.Manifest;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private WebView web;
    private String origin;
    private TextToSpeech tts;
    private boolean speechReady;
    private GeolocationPermissions.Callback locationRequest;
    private String locationOrigin;
    private boolean sameOrigin(String url) {
        if (url == null || origin == null) return false;
        Uri u=Uri.parse(url);
        return origin.equals(u.getScheme()+"://"+u.getEncodedAuthority());
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        tts=new TextToSpeech(this, status -> speechReady=status==TextToSpeech.SUCCESS);
        String last=getPreferences(0).getString("server","");
        if(last.isEmpty()) configure(); else open(last);
    }
    private void configure() {
        LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(40,80,40,32);box.setFitsSystemWindows(true);
        TextView title=new TextView(this);title.setText("RaahAsaan");title.setTextSize(34);box.addView(title);
        TextView hint=new TextView(this);hint.setText("Connect to your RaahAsaan server. Enter your HTTPS hosting address, or use localhost with USB forwarding.");box.addView(hint);
        EditText field=new EditText(this);field.setSingleLine(true);field.setInputType(17);field.setText(getPreferences(0).getString("server","http://localhost:3000"));box.addView(field);
        Button go=new Button(this);go.setText("Connect");box.addView(go);setContentView(box);
        go.setOnClickListener(v->{
            Uri u=Uri.parse(field.getText().toString().trim());
            boolean local="localhost".equals(u.getHost())||"127.0.0.1".equals(u.getHost());
            if(u.getHost()==null||u.getUserInfo()!=null||!("https".equals(u.getScheme())||(local&&"http".equals(u.getScheme())))){field.setError("Use HTTPS or http://localhost:3000");return;}
            open(u.getScheme()+"://"+u.getEncodedAuthority());
        });
    }
    private void open(String server) {
        origin=server;
        if(web!=null){web.removeJavascriptInterface("RaahDevice");web.destroy();}
        web=new WebView(this);
        LinearLayout frame=new LinearLayout(this);frame.setFitsSystemWindows(true);frame.addView(web,new LinearLayout.LayoutParams(-1,-1));setContentView(frame);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setGeolocationEnabled(true);
        web.addJavascriptInterface(new Voice(),"RaahDevice");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return !sameOrigin(req.getUrl().toString());}
            @Override public void onPageFinished(WebView w,String url){if(sameOrigin(url))getPreferences(0).edit().putString("server",server).apply();}
            @Override public void onReceivedError(WebView w,WebResourceRequest req,WebResourceError err){if(req.isForMainFrame())new AlertDialog.Builder(MainActivity.this).setTitle("Server unavailable").setMessage("Check the server address and internet or USB connection.").setPositiveButton("Retry",(d,i)->web.loadUrl(origin+"/")).setNegativeButton("Change server",(d,i)->configure()).show();}
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onGeolocationPermissionsShowPrompt(String site,GeolocationPermissions.Callback cb){
                if(!sameOrigin(site)){cb.invoke(site,false,false);return;}
                if(checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED){cb.invoke(site,true,false);return;}
                locationOrigin=site;locationRequest=cb;requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},21);
            }
        });
        web.loadUrl(origin+"/");
    }
    @Override public void onRequestPermissionsResult(int req,String[] perms,int[] res){
        super.onRequestPermissionsResult(req,perms,res);if(req==21&&locationRequest!=null){locationRequest.invoke(locationOrigin,checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED,false);locationRequest=null;}
    }
    private class Voice {
        @JavascriptInterface public void listen(){runOnUiThread(()->{
            Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);i.putExtra(RecognizerIntent.EXTRA_PROMPT,"Say a destination");
            try{startActivityForResult(i,22);}catch(ActivityNotFoundException e){web.evaluateJavascript("window.voiceError()",null);}
        });}
        @JavascriptInterface public void speak(String words){runOnUiThread(()->{if(words==null||words.isEmpty()){tts.stop();return;}if(speechReady)tts.speak(words,TextToSpeech.QUEUE_FLUSH,null,"stop");else Toast.makeText(MainActivity.this,"Speech output is unavailable.",Toast.LENGTH_SHORT).show();});}
    }
    @Override protected void onActivityResult(int req,int result,Intent data){super.onActivityResult(req,result,data);if(req!=22||web==null)return;ArrayList<String> r=data==null?null:data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        web.evaluateJavascript(result==RESULT_OK&&r!=null&&!r.isEmpty()?"window.voiceResult("+JSONObject.quote(r.get(0))+")":"window.voiceError()",null);}
    @Override public void onBackPressed(){new AlertDialog.Builder(this).setTitle("RaahAsaan").setItems(new String[]{"Continue","Home","Change server","Exit"},(d,i)->{if(i==1&&web!=null)web.loadUrl(origin+"/");if(i==2)configure();if(i==3)finish();}).show();}
    @Override protected void onDestroy(){if(tts!=null){tts.stop();tts.shutdown();}super.onDestroy();}
}
