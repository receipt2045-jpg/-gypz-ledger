/* index.html 안에 적으면 보안 설정(public/_headers의 script-src)이 막아서 파일로 뺐다 (2027-01-02) */
/* 카드마다 '전체 펼치기'. ?full=1 로 들어오면 처음부터 다 펼친다 — 상세 이미지는 접힌 채로 찍히면 안 되니까 */
(function(){
  var every=[].slice.call(document.querySelectorAll('details.wk'));
  if(/[?&]full=1/.test(location.search)){
    document.documentElement.setAttribute('data-full','1');
    every.forEach(function(d){d.open=true});
  }
  [].forEach.call(document.querySelectorAll('.ccard'),function(card){
    var b=card.querySelector('.chead button');
    var ds=[].slice.call(card.querySelectorAll('details.wk'));
    if(!b||!ds.length)return;
    function allOpen(){return ds.every(function(d){return d.open})}
    function sync(){var a=allOpen();b.textContent=a?'전체 접기':'전체 펼치기';b.classList.toggle('on',a)}
    b.addEventListener('click',function(){var a=allOpen();ds.forEach(function(d){d.open=!a});sync()});
    ds.forEach(function(d){d.addEventListener('toggle',sync)});
    sync();
  });
})();
/* 상단 탭 — 누르면 아래로 내려가는 게 아니라 그 탭만 보여준다 */
(function(){
  var nav=document.querySelector('.nav'), page=document.querySelector('.page');
  if(!nav||!page)return;
  if(document.documentElement.hasAttribute('data-full'))return;  /* 상세 이미지는 전부 펼쳐 둔다 */

  var links=[].slice.call(nav.querySelectorAll('a'));
  var keys=links.map(function(a){return a.getAttribute('href').slice(1)});
  var panes={};
  [].forEach.call(document.querySelectorAll('.pane'),function(el){panes[el.getAttribute('data-pane')]=el});
  if(keys.some(function(k){return !panes[k]}))return;             /* 짝이 안 맞으면 긴 한 장 그대로 */

  var anchor=document.getElementById('navtop');

  /* 데려다 놓을 자리. 'top' = 맨 위(오프닝 편지), 'nav' = 탭 줄이 화면 맨 위에 오게 */
  var mode='top', want=null;
  function target(m){return m==='top'?0:anchor.getBoundingClientRect().top+window.scrollY}
  function place(m){mode=m;want=target(m);window.scrollTo(0,want)}
  /* 사진이 늦게 뜨면 아래 내용이 밀려서 자리가 어긋난다.
     사용자가 우리가 놓아둔 자리에 그대로 있을 때만 다시 맞춘다 */
  function resettle(){if(want!==null&&Math.abs(window.scrollY-want)<3)place(mode)}
  addEventListener('load',resettle);
  addEventListener('resize',resettle);
  /* 웹폰트가 늦게 들어오면 글 높이가 통째로 늘어나서 자리가 1,000px 가까이 밀린다 */
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(resettle);
  if(window.ResizeObserver)new ResizeObserver(resettle).observe(document.body);
  [].forEach.call(document.images,function(im){
    if(!im.complete)im.addEventListener('load',resettle,{once:true});
  });

  function show(key,jump){
    keys.forEach(function(k){panes[k].classList.toggle('on',k===key)});
    links.forEach(function(a,i){a.classList.toggle('on',keys[i]===key)});
    if(!jump)return;
    place('nav');
    /* 첫 탭은 주소에 #을 남기지 않는다 — 남기면 새로고침했을 때
       브라우저가 오프닝 편지를 건너뛰고 거기부터 띄운다 */
    if(history.replaceState)
      history.replaceState(null,'',key===keys[0]?location.pathname+location.search:'#'+key);
  }

  links.forEach(function(a,i){
    a.addEventListener('click',function(e){e.preventDefault();show(keys[i],true)});
  });
  [].forEach.call(document.querySelectorAll('.nextp button'),function(b){
    b.addEventListener('click',function(){show(b.getAttribute('data-next'),true)});
  });
  /* 이미 페이지를 보고 있는데 #커리큘럼 같은 링크를 누른 경우 */
  addEventListener('hashchange',function(){
    var i=keys.indexOf(location.hash.replace('#',''));
    if(i>=0)show(keys[i],true);
  });

  page.classList.add('tabs');

  /* 들어올 때는 무조건 맨 위(오프닝 편지)부터. 남이 보낸 #커리큘럼 같은 링크만 예외 */
  if(history.scrollRestoration)history.scrollRestoration='manual';
  var first=location.hash.replace('#',''), deep=keys.indexOf(first)>0;
  show(deep?first:keys[0],false);
  if(deep){
    place('nav');
  }else{
    if(location.hash&&history.replaceState)
      history.replaceState(null,'',location.pathname+location.search);
    place('top');
  }
})();
