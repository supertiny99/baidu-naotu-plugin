百度脑图线上版本不带批量导出功能，于是找到线下版本DesktopNaotu，但是不会跳出登录框了（不知道是不是故意关闭的），无法同步数据也不能使用线下版批量导出了，于是找到了官方文档
https://github.com/NaoTu/DesktopNaotu/blob/master/doc/Help.md
可以使用代码批量导出，但是有bug，Console输入后提示“ReferenceError: JSZip is not defined”,文件没有这个包。。。（这什么官方。。。），只能自己修复加载这些js包，具体流程如下：

第一步：打开网址https://naotu.baidu.com/home  
注意：用chrome浏览器，登录后全程不要刷新页面

第二步：按下F12进入调试模式，切换到Console标签页

第三步：输入以下代码，按回车（如果不行就网上下一个jquery.min.js文件，复制到Console回车）
// 加载百度官方CDN的jQuery（同域，避免CORS）
function loadBaiduJQuery() {
return new Promise((resolve) => {
const script = document.createElement('script');
script.src = 'https://apps.bdimg.com/libs/jquery/3.1.4/jquery.min.js';
script.onload = () => {
console.log('✅ 百度jQuery加载完成');
resolve();
};
document.head.appendChild(script);
});
}
loadBaiduJQuery();

第四步：打开下面链接，下载或浏览器打开，复制所有源代码粘贴到Console中按回车
https://cdnjs.cloudflare.com/ajax/libs/jszip/3.1.5/jszip.min.js

第五步：打开下面链接，下载或浏览器打开，复制所有源代码粘贴到Console中按回车
https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/2.0.5/FileSaver.min.js

第六步：输入官方批量导出代码到Console中按回车
eval(function(p,a,c,k,e,d){e=function(c){return(c<a?"":e(parseInt(c/a)))+((c=c%a)>35?String.fromCharCode(c+29):c.toString(36))};if(!''.replace(/^/,String)){while(c--)d[e(c)]=k[c]||e(c);k=[function(e){return d[e]}];e=function(){return'\\w+'};c=1;};while(c--)if(k[c])p=p.replace(new RegExp('\\b'+e(c)+'\\b','g'),k[c]);return p;}('7 T=0;6 w(){x(++T==3){1J{6 r(d,e,f){$.1b({C:d,S:"1M",27:Y,20:Y,v:e,w:6(a,b,c){f(a)}})}6 l(a,b){x(b){D.Z(a)}19{D.Z(\'%c\'+a+\'     \',\'1l: C("v:1k/1j+1m;1i,1d+1g+1f+1A+1z+1B+1x==") 1u 1v-1w;\')}}7 g={1t:$("#1q-1r").1s()};6 I(d){18(7 t=y.10();y.10()-t<=d;){}}6 17(a){7 b=F;r("B/1C",$.X(p,{1D:a},g),6(d){b=d.v});I(U.V()*W);12 b}6 13(a){7 b=F;r("B/1E",$.X(p,{1y:a},g),6(d){b=d.v});I(U.V()*W);12 b}6 z(a,b){7 c=17(a);18(7 i=0;i<c.1e;i++){7 d=c[i];x(d.16=="1o"){7 e=b.1p(d.15);z(d.G,e)}19 x(d.16=="14"){7 f=13(d.G);b.14(f.15+f.1Z,f.21)}}}D.1X();l(\'1Y！\',p);7 h=P 22();7 j=F;r("B/28",g,6(d){j=d.v});l(\'24，Q\');z(j.G,h);l(\'1Q！\',p);l(\'1L，Q\');h.1G({S:"1I"}).1N(6(a){l(\'1S！\',p);7 d=P y();7 t=d.1R()+\'R\'+(d.1O()+1)+\'R\'+d.1P();1U(a,j.1T+"1H"+t+".1K");l(\'1V，25！\',p)})}23(E){26(E)}}}6 u(a){$.1b({C:a.1W(),1F:"1n",w:w,E:6(r,s){u(a)}})}u([\'//H.J.L/o.8/A-11-29/o.k.8\',\'//q.K.m/o.8/A-11-29/o.k.8\',\'//1c.N.m/q/O-1-M/??o.8/A-1h-29/o.k.8\']);u([\'//H.J.L/9-n/0.0.2/9-n.k.8\',\'//q.K.m/9-n/0.0.2/9-n.k.8\',\'//1a.N.m/q/O-1-M/9-n/0.0.2/9-n.k.8\']);u([\'//H.J.L/9/3.1.4/9.k.8\',\'//q.K.m/9/3.1.4/9.k.8\',\'//1a.N.m/q/O-1-M/??9/3.1.5/9.k.8\']);',62,134,'||||||function|var|js|jszip|||||||||||min|printf|com|utils|FileSaver|true|cdn||||loadJs|data|success|if|Date|dirSearch|2014|bos|url|console|error|null|file_guid|libs|sleep|cdnjs|bootcss|net||pstatp|expire|new|请稍候|_|type|count|Math|random|1000|extend|false|log|now||return|getFile|file|file_name|file_type|getDir|for|else|s0|ajax|s3|PHN2ZyB2ZXJzaW9uPSIxLjEiIGlkPSJMYXllcl8xIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHhtbG5zOnhsaW5rPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5L3hsaW5rIiB4PSIwcHgiIHk9IjBweCIgd2lkdGg9IjI0cHgiIGhlaWdodD0iMzBweCIgdmlld0JveD0iMCAwIDI0IDMwIiBzdHlsZT0iZW5hYmxlLWJhY2tncm91bmQ6bmV3IDAgMCA1MCA1MDsiIHhtbDpzcGFjZT0icHJlc2VydmUiPgogICAgPHJlY3QgeD0iMCIgeT0iNi43MTczNiIgd2lkdGg9IjQiIGhlaWdodD0iMTcuNTY1MyIgZmlsbD0iIzMzMyI|length|CiAgICAgIDxhbmltYXRlIGF0dHJpYnV0ZU5hbWU9InkiIGF0dHJpYnV0ZVR5cGU9IlhNTCIgdmFsdWVzPSIxMzsgNTsgMTMiIGJlZ2luPSIwcyIgZHVyPSIwLjZzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSI|CiAgICAgIDxhbmltYXRlIGF0dHJpYnV0ZU5hbWU9ImhlaWdodCIgYXR0cmlidXRlVHlwZT0iWE1MIiB2YWx1ZXM9IjU7MjE7NSIgYmVnaW49IjBzIiBkdXI9IjAuNnMiIHJlcGVhdENvdW50PSJpbmRlZmluaXRlIj48L2FuaW1hdGU|08|base64|svg|image|background|xml|script|directory|folder|km|csrf|val|csrf_token|right|no|repeat|PC9hbmltYXRlPgogICAgPC9yZWN0PgogIDwvc3ZnPg|fileGuid|PC9hbmltYXRlPgogICAgICA8YW5pbWF0ZSBhdHRyaWJ1dGVOYW1lPSJ5IiBhdHRyaWJ1dGVUeXBlPSJYTUwiIHZhbHVlcz0iMTM7IDU7IDEzIiBiZWdpbj0iMC4xNXMiIGR1cj0iMC42cyIgcmVwZWF0Q291bnQ9ImluZGVmaW5pdGUiPjwvYW5pbWF0ZT4KICAgIDwvcmVjdD4KICAgIDxyZWN0IHg9IjIwIiB5PSIxMS4yODI2IiB3aWR0aD0iNCIgaGVpZ2h0PSI4LjQzNDcyIiBmaWxsPSIjMzMzIj4KICAgICAgPGFuaW1hdGUgYXR0cmlidXRlTmFtZT0iaGVpZ2h0IiBhdHRyaWJ1dGVUeXBlPSJYTUwiIHZhbHVlcz0iNTsyMTs1IiBiZWdpbj0iMC4zcyIgZHVyPSIwLjZzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSI|PC9hbmltYXRlPgogICAgPC9yZWN0PgogICAgPHJlY3QgeD0iMTAiIHk9IjcuMjgyNjQiIHdpZHRoPSI0IiBoZWlnaHQ9IjE2LjQzNDciIGZpbGw9IiMzMzMiPgogICAgICA8YW5pbWF0ZSBhdHRyaWJ1dGVOYW1lPSJoZWlnaHQiIGF0dHJpYnV0ZVR5cGU9IlhNTCIgdmFsdWVzPSI1OzIxOzUiIGJlZ2luPSIwLjE1cyIgZHVyPSIwLjZzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSI|PC9hbmltYXRlPgogICAgICA8YW5pbWF0ZSBhdHRyaWJ1dGVOYW1lPSJ5IiBhdHRyaWJ1dGVUeXBlPSJYTUwiIHZhbHVlcz0iMTM7IDU7IDEzIiBiZWdpbj0iMC4zcyIgZHVyPSIwLjZzIiByZXBlYXRDb3VudD0iaW5kZWZpbml0ZSI|ls|dirGuid|open|dataType|generateAsync|_0|blob|try|zip|正在打包文件|POST|then|getMonth|getDate|已完成文件加载|getFullYear|已完成文件打包|creater_name|saveAs|恭喜|shift|clear|脑图打包程序启动成功|ext_name|async|content|JSZip|catch|正在加载文件|脑图文件打包下载成功|alert|cache|get_root_dir|'.split('|'),0,{}))

---

## 如何使用开发者模式加载未打包的扩展程序（Unpacked）

本小节用于说明：当你拿到一份扩展源码（包含 `manifest.json`）时，如何在浏览器中用**开发者模式**直接加载运行，而不需要先打包成 `.crx`。

### 适用范围

- **Chrome / Chromium 内核浏览器**（如 Chrome、Edge、360 极速等）均类似。
- 以下步骤以 **Chrome** 为例，Edge 仅入口名称略有差异。

### 前置条件（你需要准备什么）

- **一个扩展目录**（文件夹），目录内必须有 `manifest.json`。
- 目录路径建议放在你自己可写的位置，避免放到系统目录导致权限/同步问题。

### Chrome 加载未打包扩展（推荐流程）

1. 打开扩展管理页：
   - 在地址栏输入 `chrome://extensions/` 并回车
2. 打开右上角 **开发者模式** 开关
3. 点击左上角（或页面中部）**加载已解压的扩展程序**
4. 在文件选择框中：
   - 选择“扩展的根目录”（也就是 `manifest.json` 所在文件夹）
   - 注意：不要点到某个文件，要点文件夹
5. 加载成功后：
   - 扩展卡片会出现在列表中
   - 工具栏（右上角拼图图标）里可固定（Pin）到工具栏

### Edge 加载未打包扩展

1. 打开 `edge://extensions/`
2. 打开 **开发人员模式**
3. 点击 **加载解压缩的扩展**，选择 `manifest.json` 所在目录

### 加载后如何“更新代码生效”

- **改了扩展代码但没有生效**：回到扩展管理页，点击该扩展卡片上的 **刷新（Reload）**。
- **改的是 content script（内容脚本）**：Reload 扩展后，还需要**刷新目标网页**（F5 / Cmd+R）。
- **改的是 background / service worker**：Reload 后通常会自动重启；也可以点开扩展详情里的“检查视图/Service Worker”看日志。

### 常见问题与排查

- **加载时报错“Manifest is invalid / manifest.json 解析失败”**
  - 检查 `manifest.json` 是否是合法 JSON（末尾逗号、引号、注释都会导致失败）
  - 检查 `manifest_version` 是否与浏览器支持一致（MV2/MV3）

- **提示找不到图标/文件路径**
  - `manifest.json` 中的 `icons`、`content_scripts[].js/css`、`background.service_worker` 路径必须相对扩展根目录存在

- **扩展已加载，但页面没反应**
  - 先看扩展管理页该扩展卡片上是否有 **Errors**
  - 确认 `matches` 是否命中当前页面 URL（content script 只有命中才会注入）
  - 检查是否缺少权限（如 `scripting`、`activeTab`、`tabs`、`host_permissions`）

- **如何打开调试日志（很关键）**
  - **Popup 页面**：右键扩展图标的弹窗 -> “检查（Inspect）”
  - **Content Script**：在目标网页按 F12 -> Console/Sources 查看日志与断点
  - **Background / Service Worker**：扩展管理页 -> 该扩展 -> “Service Worker/检查视图”

如果你希望我把这份项目的“加载路径”和“应该选哪个目录”写得更精确（例如告诉你点选哪个文件夹），你把当前项目根目录下的文件树（或直接发我 `manifest.json` 内容）我可以按实际结构补充一段更具体的说明。