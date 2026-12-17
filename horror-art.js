/* ===== 《潮噪》场景与敌人美术（纯矢量，内联 data URI，离线可用、零额外请求） =====
 * 所有画面都是代码画的：夜海、雾港、灯塔与潮物。配色：深海青 + 钠灯黄 + 盐白 + 朱砂红。
 * 用法：window.EDEN_HORROR_ART[station] → 'url("data:image/svg+xml,...")'
 */
(function (root) {
  'use strict';
  function enc(svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg.replace(/\n\s*/g, ' ').trim()) + '")'; }
  var raw = {};
  var NS = "xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 260' preserveAspectRatio='xMidYMid slice'";

  /* ---------- 起点站 · 终点站台 ---------- */
  raw.station = `<svg ${NS}>
    <defs>
      <linearGradient id='s1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#04090d'/><stop offset='.55' stop-color='#0d2228'/><stop offset='1' stop-color='#143038'/></linearGradient>
      <linearGradient id='s2' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#0a1d23'/><stop offset='1' stop-color='#04090c'/></linearGradient>
      <radialGradient id='s3' cx='.55' cy='.3' r='.5'><stop offset='0' stop-color='#ffd692' stop-opacity='.95'/><stop offset='.35' stop-color='#ffb35e' stop-opacity='.35'/><stop offset='1' stop-color='#ffb35e' stop-opacity='0'/></radialGradient>
    </defs>
    <rect width='400' height='260' fill='url(#s1)'/>
    <circle cx='318' cy='62' r='46' fill='#c9d6c4' opacity='.16'/><circle cx='318' cy='62' r='22' fill='#dbe6cf'/>
    <path d='M0 172 Q90 150 170 168 T400 158 V260 H0Z' fill='#081419'/>
    <path d='M0 190 H400 V260 H0Z' fill='url(#s2)'/>
    <g opacity='.5' stroke='#8fb4b4' stroke-width='.7'>
      <path d='M20 214 H70 M110 222 H160 M230 208 H300 M320 230 H370 M60 240 H96 M200 246 H260'/>
    </g>
    <!-- 候车亭 -->
    <path d='M52 88 L236 82 L248 98 L44 104 Z' fill='#0b181c'/>
    <rect x='56' y='100' width='186' height='5' fill='#152b30'/>
    <rect x='64' y='104' width='4' height='96' fill='#0e2025'/>
    <rect x='228' y='102' width='4' height='94' fill='#0e2025'/>
    <rect x='64' y='128' width='168' height='58' fill='#0c1d22' opacity='.8'/>
    <!-- 站牌：雾港 -->
    <rect x='96' y='112' width='96' height='30' rx='2' fill='#152e33' stroke='#3e6565'/>
    <text x='144' y='132' text-anchor='middle' fill='#ffe2b0' font-family='serif' font-size='16' letter-spacing='5'>雾　港</text>
    <!-- 吊灯 -->
    <line x1='170' y1='104' x2='170' y2='118' stroke='#22393c'/>
    <circle cx='170' cy='120' r='3.5' fill='#ffd28a'/>
    <circle cx='170' cy='126' r='58' fill='url(#s3)'/>
    <!-- 时刻表立牌 -->
    <rect x='244' y='126' width='22' height='52' fill='#0d1f24' stroke='#34565a'/>
    <g stroke='#7d9c9c' stroke-width='1.2'><path d='M249 136 H261 M249 143 H258 M249 150 H261 M249 157 H255 M249 164 H260'/></g>
    <rect x='252' y='178' width='5' height='30' fill='#0a171b'/>
    <!-- 远处电线杆与雾 -->
    <path d='M300 92 V180 M288 102 H314 M290 110 H312' stroke='#0a161a' stroke-width='2'/>
    <path d='M0 106 Q50 96 110 108 T240 104 T400 112 V128 Q330 120 260 126 T110 122 T0 126Z' fill='#7fa3a3' opacity='.16'/>
    <path d='M0 176 Q70 164 150 176 T320 172 T400 180 V198 Q300 190 210 196 T60 192 T0 196Z' fill='#86adad' opacity='.13'/>
    <!-- 湿站台反光 -->
    <ellipse cx='170' cy='212' rx='56' ry='5' fill='#ffcf8c' opacity='.22'/>
    <ellipse cx='170' cy='222' rx='30' ry='2.4' fill='#ffcf8c' opacity='.12'/>
    <!-- 长椅 -->
    <rect x='92' y='198' width='110' height='5' fill='#12282d'/><rect x='100' y='210' width='4' height='16' fill='#0b1a1e'/><rect x='188' y='210' width='4' height='16' fill='#0b1a1e'/>
  </svg>`;

  /* ---------- 雾港旅社 ---------- */
  raw.inn = `<svg ${NS}>
    <defs>
      <linearGradient id='i1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#050a0d'/><stop offset='.6' stop-color='#101f24'/><stop offset='1' stop-color='#0b171b'/></linearGradient>
      <radialGradient id='i2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#ffc36e' stop-opacity='.75'/><stop offset='1' stop-color='#ffb35e' stop-opacity='0'/></radialGradient>
    </defs>
    <rect width='400' height='260' fill='url(#i1)'/>
    <circle cx='70' cy='54' r='40' fill='#c9d6c4' opacity='.1'/><circle cx='70' cy='54' r='20' fill='#d5e0cc' opacity='.65'/>
    <path d='M0 196 Q100 186 200 194 T400 190 V260 H0Z' fill='#071115'/>
    <!-- 后巷屋顶 -->
    <path d='M0 150 L30 126 L66 150 V200 H0Z' fill='#0a1418'/><path d='M300 142 L340 118 L400 146 V200 H300Z' fill='#0b1519'/>
    <!-- 旅社主体 -->
    <path d='M108 92 L206 62 L304 92 V222 H108Z' fill='#142228'/>
    <path d='M96 96 L206 58 L316 96 L304 104 L206 72 L108 104Z' fill='#1e3036'/>
    <rect x='118' y='104' width='176' height='4' fill='#253b40'/>
    <rect x='122' y='164' width='168' height='3' fill='#223a40'/>
    <!-- 二楼窗：一扇亮着，一扇黑着 -->
    <rect x='130' y='118' width='42' height='36' fill='#0a1418' stroke='#2d484d' stroke-width='2'/>
    <rect x='132' y='120' width='38' height='32' fill='#ffbf6e' opacity='.85'/>
    <path d='M132 120 H170 V152 H132Z' fill='none' stroke='#8f5b2e' stroke-width='1'/><path d='M151 120 V152 M132 136 H170' stroke='#8f5b2e' stroke-width='1.4'/>
    <circle cx='186' cy='152' r='46' fill='url(#i2)'/>
    <rect x='238' y='118' width='42' height='36' fill='#081015' stroke='#2d484d' stroke-width='2'/>
    <path d='M259 118 V154 M238 136 H280' stroke='#22383d' stroke-width='1.4'/>
    <!-- 一楼门厅 -->
    <rect x='132' y='176' width='58' height='46' fill='#0c171b' stroke='#2c474c' stroke-width='2'/>
    <rect x='140' y='182' width='42' height='24' fill='#ffc274' opacity='.5'/>
    <circle cx='178' cy='200' r='2' fill='#e9c98e'/>
    <rect x='208' y='178' width='64' height='38' fill='#0b1519' stroke='#2c474c' stroke-width='2'/>
    <rect x='214' y='184' width='52' height='26' fill='#ffb866' opacity='.35'/>
    <!-- 招牌：雾港旅社 -->
    <rect x='142' y='150' width='118' height='22' rx='2' fill='#1a2c31' stroke='#4a6a6a'/>
    <text x='201' y='166' text-anchor='middle' fill='#ffdca2' font-family='serif' font-size='13' letter-spacing='4'>雾港旅社</text>
    <!-- 红灯笼 -->
    <line x1='104' y1='96' x2='104' y2='112' stroke='#2a3e41'/><ellipse cx='104' cy='124' rx='9' ry='12' fill='#d24a35'/><ellipse cx='104' cy='124' rx='4' ry='10' fill='#ff9a6b' opacity='.7'/><circle cx='104' cy='124' r='34' fill='url(#i2)' opacity='.6'/>
    <!-- 雨丝 -->
    <g stroke='#a9c7c7' stroke-width='.6' opacity='.28'><path d='M30 30 L24 62 M88 14 L82 44 M340 22 L334 56 M372 60 L366 92 M260 10 L254 36 M20 100 L14 130 M356 110 L350 138'/></g>
    <path d='M0 204 Q120 194 220 204 T400 200 V216 Q280 208 180 214 T0 214Z' fill='#8fb0b0' opacity='.16'/>
    <ellipse cx='161' cy='232' rx='70' ry='7' fill='#ffc274' opacity='.16'/>
  </svg>`;

  /* ---------- 潮汐诊所 ---------- */
  raw.clinic = `<svg ${NS}>
    <defs>
      <linearGradient id='c1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#050b0d'/><stop offset='.55' stop-color='#0d2023'/><stop offset='1' stop-color='#0a171a'/></linearGradient>
      <radialGradient id='c2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#7dffb0' stop-opacity='.9'/><stop offset='.4' stop-color='#4be08f' stop-opacity='.3'/><stop offset='1' stop-color='#4be08f' stop-opacity='0'/></radialGradient>
      <linearGradient id='c3' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#9fd6d1' stop-opacity='.7'/><stop offset='1' stop-color='#2f6b69' stop-opacity='.25'/></linearGradient>
    </defs>
    <rect width='400' height='260' fill='url(#c1)'/>
    <circle cx='332' cy='50' r='16' fill='#c8d6c2' opacity='.5'/>
    <!-- 白色瓷砖楼 -->
    <rect x='64' y='70' width='272' height='160' fill='#15292c'/>
    <rect x='64' y='70' width='272' height='10' fill='#244045'/>
    <path d='M64 70 L200 40 L336 70Z' fill='#1b3237'/>
    <g stroke='#1f383c' stroke-width='1' opacity='.8'>
      <path d='M64 100 H336 M64 130 H336 M64 160 H336 M64 190 H336 M64 220 H336'/>
      <path d='M100 80 V230 M140 80 V230 M180 80 V230 M220 80 V230 M260 80 V230 M300 80 V230'/>
    </g>
    <!-- 发光的鱼缸窗 -->
    <rect x='92' y='112' width='112' height='64' rx='2' fill='#071417' stroke='#3e6364' stroke-width='3'/>
    <rect x='96' y='116' width='104' height='56' fill='url(#c3)'/>
    <g fill='none' stroke='#8fe7c4' stroke-width='1.1' opacity='.6'><path d='M100 132 Q120 126 142 134 T188 130'/><path d='M104 152 Q130 144 154 154 T196 148'/><circle cx='168' cy='127' r='2.5'/><circle cx='122' cy='146' r='1.8'/><circle cx='182' cy='142' r='1.4'/></g>
    <circle cx='148' cy='144' r='66' fill='url(#c2)' opacity='.45'/>
    <!-- 绿色十字 -->
    <g transform='translate(262 118)'><rect x='-5' y='-20' width='10' height='40' fill='#7dffb0'/><rect x='-20' y='-5' width='40' height='10' fill='#7dffb0'/><circle r='44' fill='url(#c2)' opacity='.55'/></g>
    <!-- 门与台阶 -->
    <rect x='240' y='172' width='44' height='58' fill='#081316' stroke='#34585a' stroke-width='2'/>
    <rect x='244' y='176' width='36' height='22' fill='#9acfcb' opacity='.25'/>
    <path d='M232 230 H292 V244 H232Z' fill='#102226'/>
    <!-- 输液架 -->
    <path d='M352 150 V232 M342 156 H362 M352 156 L348 170 M352 156 L357 170' stroke='#76999b' stroke-width='2' fill='none'/>
    <rect x='345' y='170' width='12' height='20' rx='4' fill='#bfe6e0' opacity='.55'/>
    <text x='200' y='62' text-anchor='middle' fill='#a7c5c1' font-family='serif' font-size='11' letter-spacing='6'>潮 汐 诊 所</text>
    <path d='M0 214 Q90 202 180 214 T400 208 V260 H0Z' fill='#061013' opacity='.85'/>
    <g stroke='#9dc9c5' stroke-width='.6' opacity='.22'><path d='M36 24 L30 54 M76 10 L70 40 M360 30 L354 62 M386 80 L380 110 M20 80 L14 108'/></g>
    <ellipse cx='148' cy='242' rx='84' ry='8' fill='#4be08f' opacity='.12'/>
  </svg>`;

  /* ---------- 退潮鱼市 ---------- */
  raw.market = `<svg ${NS}>
    <defs>
      <linearGradient id='m1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#060a0c'/><stop offset='.6' stop-color='#122023'/><stop offset='1' stop-color='#0a1417'/></linearGradient>
      <radialGradient id='m2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#ffd185' stop-opacity='.95'/><stop offset='.3' stop-color='#ffae55' stop-opacity='.4'/><stop offset='1' stop-color='#ffae55' stop-opacity='0'/></radialGradient>
    </defs>
    <rect width='400' height='260' fill='url(#m1)'/>
    <circle cx='58' cy='50' r='17' fill='#c9d6c4' opacity='.4'/>
    <!-- 远处海堤 -->
    <path d='M0 128 H400 V148 H0Z' fill='#0d1b1f'/><path d='M0 140 Q100 132 200 140 T400 136' stroke='#4f7374' fill='none' opacity='.5'/>
    <!-- 棚顶 -->
    <path d='M20 96 L140 72 L152 92 L30 114Z' fill='#2a3b3b'/>
    <path d='M196 98 L300 66 L330 88 L214 116Z' fill='#33312b'/>
    <path d='M296 116 L400 92 L400 116 L306 132Z' fill='#1e2f33'/>
    <!-- 支柱 -->
    <g fill='#0c1a1e'><rect x='34' y='110' width='4' height='120'/><rect x='138' y='92' width='4' height='122'/><rect x='214' y='112' width='4' height='108'/><rect x='322' y='90' width='4' height='126'/><rect x='392' y='98' width='4' height='118'/></g>
    <!-- 灯泡串 -->
    <path d='M20 110 Q64 128 110 112 T200 110 T300 106 T400 116' fill='none' stroke='#3b4c4c' stroke-width='1.2'/>
    <g fill='#ffd48a'><circle cx='62' cy='121' r='3'/><circle cx='108' cy='115' r='3'/><circle cx='160' cy='112' r='3'/><circle cx='222' cy='111' r='3'/><circle cx='282' cy='108' r='3'/><circle cx='346' cy='111' r='3'/></g>
    <g opacity='.55'><circle cx='62' cy='121' r='26' fill='url(#m2)'/><circle cx='160' cy='112' r='30' fill='url(#m2)'/><circle cx='282' cy='108' r='30' fill='url(#m2)'/><circle cx='346' cy='111' r='24' fill='url(#m2)'/></g>
    <!-- 鱼摊：一排没有鳞的鱼 -->
    <path d='M42 178 H132 L126 198 H48Z' fill='#132a2e' stroke='#2d4b4d'/>
    <g fill='#a9c4bd' opacity='.8'><ellipse cx='58' cy='176' rx='12' ry='4' transform='rotate(-8 58 176)'/><ellipse cx='82' cy='174' rx='14' ry='4' transform='rotate(4 82 174)'/><ellipse cx='108' cy='176' rx='12' ry='4' transform='rotate(-4 108 176)'/><ellipse cx='122' cy='180' rx='9' ry='3'/></g>
    <path d='M70 174 l6 -5 l2 6Z M96 174 l5 -5 l2 6Z M116 176 l4 -4 l2 5Z' fill='#8aa9a2'/>
    <!-- 第二摊 -->
    <path d='M228 150 H326 L318 172 H236Z' fill='#16282b' stroke='#31494b'/>
    <g fill='#8fb0aa' opacity='.75'><ellipse cx='248' cy='149' rx='12' ry='4'/><ellipse cx='272' cy='147' rx='14' ry='4'/><ellipse cx='298' cy='149' rx='12' ry='4'/></g>
    <!-- 塑料布与冰柜 -->
    <path d='M132 130 Q150 160 136 190 L150 188 Q162 158 146 128Z' fill='#6b8a86' opacity='.35'/>
    <rect x='340' y='176' width='46' height='46' fill='#152b2f' stroke='#35555a'/>
    <path d='M340 190 H386' stroke='#35555a'/>
    <!-- 湿地面 -->
    <path d='M0 200 Q100 192 200 200 T400 196 V260 H0Z' fill='#071215'/>
    <ellipse cx='84' cy='226' rx='52' ry='6' fill='#ffbf6e' opacity='.16'/>
    <ellipse cx='268' cy='220' rx='60' ry='6' fill='#ffbf6e' opacity='.12'/>
    <g stroke='#7fa5a2' stroke-width='.6' opacity='.24'><path d='M30 40 L24 70 M120 16 L114 46 M356 28 L350 58 M378 70 L372 96 M16 110 L10 136'/></g>
  </svg>`;

  /* ---------- 潮生神社 ---------- */
  raw.shrine = `<svg ${NS}>
    <defs>
      <linearGradient id='h1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#050a0c'/><stop offset='.55' stop-color='#0d1d21'/><stop offset='1' stop-color='#071115'/></linearGradient>
      <radialGradient id='h2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#ff8e5e' stop-opacity='.8'/><stop offset='1' stop-color='#ff6b3a' stop-opacity='0'/></radialGradient>
    </defs>
    <rect width='400' height='260' fill='url(#h1)'/>
    <circle cx='300' cy='58' r='40' fill='#c9d6c4' opacity='.13'/><circle cx='300' cy='58' r='23' fill='#d4dfca' opacity='.85'/>
    <!-- 山与林 -->
    <path d='M0 170 Q80 120 150 146 T300 128 T400 156 V260 H0Z' fill='#0a171b'/>
    <g fill='#071216'><path d='M30 170 L52 122 L74 170Z'/><path d='M70 164 L96 100 L124 164Z'/><path d='M330 166 L356 108 L384 166Z'/><path d='M296 170 L318 126 L342 170Z'/></g>
    <!-- 石阶 -->
    <g fill='#122328' stroke='#213b40' stroke-width='1'><rect x='150' y='236' width='104' height='10'/><rect x='158' y='224' width='88' height='10'/><rect x='166' y='212' width='72' height='10'/><rect x='174' y='200' width='56' height='10'/><rect x='180' y='188' width='44' height='10'/></g>
    <!-- 鸟居 -->
    <g fill='#8f2a22'>
      <path d='M128 118 Q204 100 280 118 L276 132 Q204 116 132 132Z'/>
      <rect x='124' y='130' width='160' height='9'/>
      <rect x='154' y='132' width='11' height='96'/>
      <rect x='244' y='132' width='11' height='96'/>
      <rect x='184' y='122' width='12' height='50' fill='#7c231d'/>
    </g>
    <path d='M150 142 Q204 152 258 142' fill='none' stroke='#d8c9a1' stroke-width='3' stroke-dasharray='5 4' opacity='.7'/>
    <!-- 石灯笼 -->
    <g fill='#1d3338'><rect x='86' y='196' width='12' height='44'/><rect x='76' y='184' width='32' height='12'/><path d='M72 184 L92 166 L112 184Z'/><rect x='302' y='200' width='12' height='42'/><rect x='292' y='188' width='32' height='12'/><path d='M288 188 L308 170 L328 188Z'/></g>
    <rect x='86' y='166' width='12' height='18' fill='#ffb066'/><rect x='302' y='170' width='12' height='18' fill='#ffb066'/>
    <circle cx='92' cy='174' r='30' fill='url(#h2)' opacity='.7'/><circle cx='308' cy='178' r='28' fill='url(#h2)' opacity='.6'/>
    <!-- 盐堆与盐盆 -->
    <path d='M150 250 Q204 220 260 250Z' fill='#c9d8d2' opacity='.5'/>
    <ellipse cx='204' cy='246' rx='44' ry='8' fill='#e6efe9' opacity='.35'/>
    <g fill='#e8f2ee' opacity='.75'><circle cx='162' cy='240' r='1.2'/><circle cx='188' cy='228' r='1'/><circle cx='222' cy='232' r='1.3'/><circle cx='246' cy='242' r='.9'/><circle cx='130' cy='214' r='.8'/><circle cx='274' cy='206' r='1'/></g>
    <path d='M0 200 Q60 190 120 202 T260 196 T400 204 V218 Q300 212 200 216 T40 214 T0 216Z' fill='#8fb0b0' opacity='.13'/>
  </svg>`;

  /* ---------- 雾港邮电所 ---------- */
  raw.post = `<svg ${NS}>
    <defs>
      <linearGradient id='p1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#04090c'/><stop offset='.6' stop-color='#0b1c21'/><stop offset='1' stop-color='#071317'/></linearGradient>
      <radialGradient id='p2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#ffd692' stop-opacity='.9'/><stop offset='.4' stop-color='#ffb35e' stop-opacity='.3'/><stop offset='1' stop-color='#ffb35e' stop-opacity='0'/></radialGradient>
      <radialGradient id='p3' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#e5483c' stop-opacity='.9'/><stop offset='1' stop-color='#e5483c' stop-opacity='0'/></radialGradient>
    </defs>
    <rect width='400' height='260' fill='url(#p1)'/>
    <!-- 发射塔 -->
    <path d='M330 40 L314 150 M330 40 L346 150 M318 110 H342 M322 84 H338 M314 134 H346' stroke='#34555a' stroke-width='2' fill='none'/>
    <circle cx='330' cy='40' r='4' fill='#ff5a48'/><circle cx='330' cy='40' r='24' fill='url(#p3)'/>
    <g stroke='#ff6a58' fill='none' opacity='.5'><path d='M310 30 Q330 14 350 30'/><path d='M300 20 Q330 0 360 20'/></g>
    <!-- 主楼 -->
    <rect x='48' y='88' width='250' height='140' fill='#13252a'/>
    <path d='M40 88 L173 62 L306 88Z' fill='#1c3237'/>
    <rect x='48' y='88' width='250' height='6' fill='#2a454a'/>
    <!-- 邮政绿招牌 -->
    <rect x='84' y='98' width='178' height='26' rx='2' fill='#12352f' stroke='#3f7d6b'/>
    <text x='173' y='116' text-anchor='middle' fill='#c9ead9' font-family='serif' font-size='13' letter-spacing='4'>雾港邮电所</text>
    <!-- 大窗：分拣室 -->
    <rect x='84' y='138' width='104' height='58' fill='#ffc274' opacity='.74'/>
    <g stroke='#4b321d' stroke-width='2'><path d='M84 138 H188 V196 H84Z' fill='none'/><path d='M136 138 V196 M84 167 H188'/></g>
    <!-- 窗里飞散的信 -->
    <g fill='#fff3dc' opacity='.85'><rect x='94' y='150' width='16' height='10' transform='rotate(-14 102 155)'/><rect x='112' y='174' width='16' height='10' transform='rotate(12 120 179)'/><rect x='146' y='148' width='16' height='10' transform='rotate(22 154 153)'/><rect x='156' y='178' width='14' height='9' transform='rotate(-18 163 182)'/></g>
    <!-- 门 -->
    <rect x='212' y='142' width='54' height='86' fill='#0a171b' stroke='#34555a' stroke-width='2'/>
    <rect x='218' y='148' width='42' height='30' fill='#7fa5a4' opacity='.22'/>
    <circle cx='256' cy='190' r='2.2' fill='#d9c08e'/>
    <!-- 邮筒 -->
    <rect x='300' y='192' width='24' height='38' rx='3' fill='#1f4a40'/><rect x='300' y='186' width='24' height='8' rx='4' fill='#2c6354'/><rect x='305' y='200' width='14' height='4' fill='#0b1c19'/>
    <!-- 麦克风/喇叭 -->
    <g transform='translate(322 110)'><rect x='-4' y='0' width='8' height='22' fill='#4a6868'/><path d='M-10 22 H10 L16 46 H-16Z' fill='#7d9898'/><circle cx='0' cy='10' r='22' fill='url(#p2)' opacity='.4'/></g>
    <!-- 飞在空中的信 -->
    <g fill='#e8dcc0' opacity='.75'><rect x='250' y='52' width='12' height='8' transform='rotate(18 256 56)'/><rect x='276' y='72' width='10' height='7' transform='rotate(-24 281 75)'/><rect x='226' y='30' width='9' height='6' transform='rotate(34 230 33)'/><rect x='118' y='40' width='10' height='7' transform='rotate(-16 123 43)'/></g>
    <path d='M0 204 Q100 194 200 204 T400 200 V260 H0Z' fill='#061013'/>
    <ellipse cx='136' cy='232' rx='84' ry='7' fill='#ffbf6e' opacity='.15'/>
    <path d='M0 214 Q70 204 150 214 T320 210 T400 216 V230 Q300 222 210 228 T50 226 T0 228Z' fill='#8fb0b0' opacity='.13'/>
    <g stroke='#a9c7c7' stroke-width='.6' opacity='.25'><path d='M28 22 L22 54 M64 8 L58 36 M380 100 L374 130 M244 10 L238 40'/></g>
  </svg>`;

  /* ---------- 潮间带 ---------- */
  raw.tideflat = `<svg ${NS}>
    <defs>
      <linearGradient id='t1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#04090d'/><stop offset='.42' stop-color='#0c1e25'/><stop offset='.55' stop-color='#163138'/><stop offset='.56' stop-color='#0a1a1f'/><stop offset='1' stop-color='#050d10'/></linearGradient>
      <radialGradient id='t2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#e8f2e2' stop-opacity='.9'/><stop offset='.3' stop-color='#bfe0d6' stop-opacity='.25'/><stop offset='1' stop-color='#bfe0d6' stop-opacity='0'/></radialGradient>
      <linearGradient id='t3' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#cfe4dc' stop-opacity='.7'/><stop offset='1' stop-color='#cfe4dc' stop-opacity='0'/></linearGradient>
    </defs>
    <rect width='400' height='260' fill='url(#t1)'/>
    <!-- 巨大的月亮 -->
    <circle cx='204' cy='112' r='74' fill='url(#t2)' opacity='.65'/>
    <circle cx='204' cy='112' r='34' fill='#e2ead6'/><circle cx='214' cy='106' r='34' fill='#0c1e25' opacity='.9'/>
    <!-- 海平线 -->
    <rect x='0' y='140' width='400' height='2' fill='#9fc4bd' opacity='.25'/>
    <!-- 沉船桅杆 -->
    <g stroke='#0a171b' fill='none'><path d='M44 184 L52 96' stroke-width='4'/><path d='M52 110 L82 126 M50 132 L24 142 M50 98 L78 112' stroke-width='2.2'/><path d='M60 190 L60 140' stroke-width='3'/></g>
    <path d='M28 150 Q50 138 80 122 L78 134 Q52 148 30 158Z' fill='#13292e' opacity='.7'/>
    <!-- 半埋的电话亭 -->
    <g transform='translate(304 148)'><rect x='0' y='0' width='36' height='58' fill='#132b2f' stroke='#3b5f61' stroke-width='2'/><rect x='5' y='6' width='26' height='36' fill='#9fd2c8' opacity='.25'/><path d='M0 0 L18 -10 L36 0Z' fill='#1a363b'/><path d='M18 0 V58' stroke='#3b5f61'/></g>
    <!-- 沉没的钟楼 -->
    <g transform='translate(104 120)'><path d='M0 64 V10 L16 -6 L32 10 V64Z' fill='#0d1c20' stroke='#274146'/><path d='M-4 12 H36 L16 -6Z' fill='#163036'/><rect x='9' y='20' width='14' height='20' rx='7' fill='#163036' stroke='#42605f'/><path d='M16 40 V48' stroke='#42605f'/><circle cx='16' cy='52' r='4' fill='#e0b46a' opacity='.8'/></g>
    <!-- 退潮后的海床纹理 -->
    <g stroke='#5f8682' fill='none' opacity='.3' stroke-width='1'><path d='M0 172 Q40 166 80 172 T160 170 T240 174 T320 170 T400 174'/><path d='M0 190 Q60 184 120 190 T240 188 T360 192 T400 188'/><path d='M0 214 Q50 206 110 214 T220 210 T330 216 T400 210'/><path d='M0 238 Q70 230 140 238 T280 234 T400 240'/></g>
    <!-- 水洼：发光的铁盒 -->
    <ellipse cx='222' cy='206' rx='78' ry='20' fill='#143239' opacity='.9'/>
    <ellipse cx='222' cy='206' rx='78' ry='20' fill='none' stroke='#7fb4b0' opacity='.35'/>
    <ellipse cx='222' cy='204' rx='34' ry='8' fill='#ffcf8c' opacity='.16'/>
    <rect x='204' y='198' width='30' height='16' rx='1.5' fill='#3a2c22' stroke='#a8764a' stroke-width='1.4'/><path d='M204 204 H234' stroke='#a8764a' stroke-width='1.4'/><circle cx='219' cy='207' r='2' fill='#e9c98e'/>
    <ellipse cx='222' cy='214' rx='30' ry='4' fill='#000' opacity='.35'/>
    <!-- 远处站着的人影 -->
    <g transform='translate(352 150)' fill='#040c0f'><circle cx='0' cy='4' r='4'/><path d='M-5 8 Q0 6 5 8 L7 54 H-8Z'/><path d='M-6 54 L-8 100 H-3 L0 62 L3 100 H8 L5 54Z'/></g>
    <!-- 月影倒影 -->
    <g fill='#d5e6dd' opacity='.22'><ellipse cx='204' cy='172' rx='22' ry='1.6'/><ellipse cx='204' cy='180' rx='14' ry='1.4'/><ellipse cx='204' cy='188' rx='8' ry='1.2'/></g>
    <!-- 低雾 -->
    <path d='M0 130 Q70 122 150 132 T300 128 T400 134 V148 Q320 140 240 146 T100 142 T0 146Z' fill='#a9cbc8' opacity='.16'/>
    <path d='M0 222 Q80 214 160 224 T320 220 T400 224 V236 Q300 230 200 234 T0 232Z' fill='#9dc2c0' opacity='.12'/>
  </svg>`;

  /* ---------- 白鹭灯塔 ---------- */
  raw.lighthouse = `<svg ${NS}>
    <defs>
      <linearGradient id='l1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#04090d'/><stop offset='.6' stop-color='#0e2228'/><stop offset='1' stop-color='#0a1a1e'/></linearGradient>
      <radialGradient id='l2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#ffe3ae' stop-opacity='.95'/><stop offset='.35' stop-color='#ffc36e' stop-opacity='.4'/><stop offset='1' stop-color='#ffc36e' stop-opacity='0'/></radialGradient>
      <linearGradient id='l3' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#fff0c9' stop-opacity='.55'/><stop offset='1' stop-color='#fff0c9' stop-opacity='0'/></linearGradient>
    </defs>
    <rect width='400' height='260' fill='url(#l1)'/>
    <circle cx='84' cy='54' r='46' fill='#c9d6c4' opacity='.1'/><circle cx='84' cy='54' r='24' fill='#d9e3cf' opacity='.9'/>
    <!-- 海 -->
    <rect x='0' y='182' width='400' height='78' fill='#08161a'/>
    <g stroke='#9bc3c0' opacity='.2' stroke-width='.8' fill='none'><path d='M0 196 Q40 192 80 196 T160 196 T240 198 T320 196 T400 198'/><path d='M0 212 Q60 208 120 212 T240 212 T360 214 T400 212'/><path d='M0 232 Q50 228 100 232 T200 232 T300 234 T400 232'/></g>
    <!-- 礁石 -->
    <path d='M196 260 L222 218 L252 196 L286 186 L330 188 L400 200 V260Z' fill='#071115'/>
    <!-- 灯塔 -->
    <path d='M272 196 L282 108 H310 L320 196Z' fill='#b8c4bd'/>
    <path d='M274 182 L322 182 L320 196 L272 196Z' fill='#1b2f33'/>
    <path d='M277 164 H314 V176 H276Z' fill='#a63a30'/><path d='M279 132 H312 V142 H278Z' fill='#a63a30'/>
    <path d='M278 108 H314 V114 H277Z' fill='#1a2b2f'/>
    <rect x='283' y='88' width='26' height='20' fill='#1a2b2f'/><rect x='287' y='92' width='18' height='12' fill='#ffd792'/>
    <path d='M280 88 L296 74 L312 88Z' fill='#24393c'/>
    <!-- 光束 -->
    <path d='M287 98 L0 58 L0 122Z' fill='url(#l3)' opacity='.4'/>
    <path d='M305 98 L400 70 L400 112Z' fill='url(#l3)' opacity='.22'/>
    <circle cx='296' cy='98' r='52' fill='url(#l2)'/>
    <!-- 小屋 -->
    <rect x='214' y='188' width='34' height='22' fill='#0f1e22'/><path d='M210 188 L231 176 L252 188Z' fill='#172b2f'/><rect x='226' y='196' width='8' height='8' fill='#ffc274' opacity='.7'/>
    <!-- 雾 -->
    <path d='M0 170 Q80 160 170 172 T330 166 T400 172 V190 Q300 180 210 186 T50 184 T0 186Z' fill='#8fb0b0' opacity='.15'/>
    <path d='M0 206 Q80 198 160 208 T320 204 T400 208 V222 Q300 216 200 220 T0 220Z' fill='#8fb0b0' opacity='.12'/>
    <g stroke='#a9c7c7' stroke-width='.6' opacity='.22'><path d='M40 24 L34 54 M150 12 L144 40 M370 30 L364 60 M16 96 L10 124'/></g>
  </svg>`;

  /* ---------- 封面大图（竖幅）：灯塔与潮 ---------- */
  raw.gate = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 620' preserveAspectRatio='xMidYMid slice'>
    <defs>
      <linearGradient id='g1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#03070a'/><stop offset='.42' stop-color='#0b1c22'/><stop offset='.62' stop-color='#123038'/><stop offset='.63' stop-color='#0a1a1f'/><stop offset='1' stop-color='#03090c'/></linearGradient>
      <radialGradient id='g2' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#ffe6b5' stop-opacity='.95'/><stop offset='.35' stop-color='#ffc36e' stop-opacity='.4'/><stop offset='1' stop-color='#ffc36e' stop-opacity='0'/></radialGradient>
      <linearGradient id='g3' x1='1' y1='0' x2='0' y2='0'><stop offset='0' stop-color='#fff0c9' stop-opacity='.5'/><stop offset='1' stop-color='#fff0c9' stop-opacity='0'/></linearGradient>
      <radialGradient id='g4' cx='.5' cy='.5' r='.5'><stop offset='0' stop-color='#e9f2e4' stop-opacity='.8'/><stop offset='.4' stop-color='#a9d0cb' stop-opacity='.16'/><stop offset='1' stop-color='#a9d0cb' stop-opacity='0'/></radialGradient>
      <linearGradient id='g5' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#8fb0b0' stop-opacity='0'/><stop offset='.5' stop-color='#8fb0b0' stop-opacity='.2'/><stop offset='1' stop-color='#8fb0b0' stop-opacity='0'/></linearGradient>
    </defs>
    <rect width='400' height='620' fill='url(#g1)'/>
    <!-- 星与月 -->
    <g fill='#dfe9dc' opacity='.55'><circle cx='40' cy='60' r='1'/><circle cx='92' cy='112' r='.8'/><circle cx='150' cy='40' r='1.1'/><circle cx='212' cy='92' r='.7'/><circle cx='60' cy='170' r='.8'/><circle cx='180' cy='150' r='.7'/><circle cx='120' cy='210' r='1'/></g>
    <circle cx='292' cy='150' r='96' fill='url(#g4)' opacity='.8'/>
    <circle cx='292' cy='150' r='46' fill='#dde6d3'/><circle cx='312' cy='140' r='46' fill='#0b1c22' opacity='.92'/>
    <!-- 远海 -->
    <rect x='0' y='382' width='400' height='238' fill='#061418'/>
    <g stroke='#9bc3c0' opacity='.2' stroke-width='.9' fill='none'>
      <path d='M0 400 Q50 395 100 400 T200 400 T300 402 T400 400'/><path d='M0 428 Q70 422 140 428 T280 426 T400 430'/><path d='M0 462 Q60 455 120 462 T240 460 T360 464 T400 460'/><path d='M0 506 Q80 498 160 506 T320 504 T400 508'/><path d='M0 560 Q60 552 120 560 T240 556 T360 560 T400 558'/>
    </g>
    <!-- 月影 -->
    <g fill='#d5e6dd' opacity='.16'><ellipse cx='250' cy='404' rx='38' ry='2'/><ellipse cx='246' cy='418' rx='24' ry='1.8'/><ellipse cx='252' cy='436' rx='14' ry='1.6'/><ellipse cx='248' cy='460' rx='9' ry='1.4'/></g>
    <!-- 礁石山 -->
    <path d='M150 620 L190 500 L226 448 L268 428 L318 432 L356 452 L400 470 V620Z' fill='#050f13'/>
    <path d='M186 502 L226 448 L268 428 L262 446 L232 478 L210 512Z' fill='#0e2024' opacity='.8'/>
    <!-- 灯塔 -->
    <path d='M264 432 L276 250 H308 L322 432Z' fill='#b5c1ba'/>
    <path d='M266 404 L320 404 L322 432 L264 432Z' fill='#182b2f'/>
    <path d='M270 364 H316 V380 H269Z' fill='#a2392f'/><path d='M273 306 H313 V322 H272Z' fill='#a2392f'/>
    <path d='M272 250 H312 V262 H271Z' fill='#182b2f'/>
    <rect x='279' y='222' width='28' height='28' fill='#16282c'/><rect x='284' y='227' width='18' height='18' fill='#ffd792'/>
    <path d='M275 222 L292 202 L311 222Z' fill='#203639'/>
    <line x1='292' y1='202' x2='292' y2='186' stroke='#203639' stroke-width='2'/>
    <path d='M282 230 L0 130 L0 330Z' fill='url(#g3)' opacity='.42'/>
    <path d='M302 230 L400 190 L400 282Z' fill='url(#g3)' opacity='.22'/>
    <circle cx='292' cy='234' r='86' fill='url(#g2)'/>
    <!-- 守夜小屋 -->
    <rect x='206' y='470' width='44' height='30' fill='#0c1b1f'/><path d='M200 470 L228 452 L256 470Z' fill='#142a2e'/><rect x='222' y='480' width='10' height='10' fill='#ffc274' opacity='.75'/>
    <!-- 雾带 -->
    <rect x='0' y='330' width='400' height='70' fill='url(#g5)'/><rect x='0' y='470' width='400' height='90' fill='url(#g5)'/>
    <!-- 前景芦苇/铁丝 -->
    <g stroke='#030a0d' stroke-width='2.4' fill='none'><path d='M24 620 Q20 560 34 520'/><path d='M48 620 Q52 566 40 536'/><path d='M372 620 Q376 556 364 510'/><path d='M392 620 Q388 570 398 540'/></g>
    <rect x='0' y='596' width='400' height='24' fill='#02070a' opacity='.7'/>
  </svg>`;

  /* ---------- 敌人：盐衣 ---------- */
  raw.saltcoat = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'>
    <defs>
      <radialGradient id='e1' cx='.5' cy='.45' r='.55'><stop offset='0' stop-color='#7fb7b4' stop-opacity='.35'/><stop offset='1' stop-color='#7fb7b4' stop-opacity='0'/></radialGradient>
      <linearGradient id='e2' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#e9f1ea'/><stop offset='.6' stop-color='#9fb4b1'/><stop offset='1' stop-color='#5a7173'/></linearGradient>
    </defs>
    <ellipse cx='150' cy='160' rx='130' ry='130' fill='url(#e1)'/>
    <!-- 驼背的身躯 -->
    <path d='M62 292 Q58 226 96 186 Q120 160 128 132 L172 130 Q182 158 208 178 Q248 214 244 292Z' fill='url(#e2)'/>
    <path d='M96 186 Q120 160 128 132 L150 156 L172 130 Q182 158 208 178 Q180 190 150 176 Q120 190 96 186Z' fill='#c6d6d2' opacity='.7'/>
    <!-- 兜帽 / 头 -->
    <path d='M118 132 Q112 84 150 62 Q190 84 184 132 Q166 150 150 150 Q134 150 118 132Z' fill='#d7e2dd'/>
    <path d='M124 124 Q122 94 150 76 Q178 94 176 124 Q168 140 150 142 Q132 140 124 124Z' fill='#253b3f'/>
    <!-- 空洞的眼与嘴 -->
    <ellipse cx='138' cy='108' rx='5' ry='7' fill='#03090b'/><ellipse cx='162' cy='108' rx='5' ry='7' fill='#03090b'/>
    <path d='M140 128 Q150 122 160 128 Q150 136 140 128Z' fill='#03090b'/>
    <circle cx='138' cy='108' r='2' fill='#7dffd0' opacity='.55'/><circle cx='162' cy='108' r='2' fill='#7dffd0' opacity='.55'/>
    <!-- 盐晶棱角 -->
    <g fill='#f2f8f3' opacity='.9'>
      <path d='M78 214 l12 -14 l10 12 l-8 16Z'/><path d='M104 244 l10 -18 l14 10 l-6 18Z'/><path d='M196 228 l14 -14 l10 16 l-12 12Z'/><path d='M72 262 l12 -10 l8 12 l-10 12Z'/><path d='M214 260 l12 -14 l8 16 l-10 10Z'/>
      <path d='M122 164 l8 -12 l8 12 l-6 12Z'/><path d='M166 170 l10 -10 l6 14Z'/>
    </g>
    <g fill='#6e8a89' opacity='.5'><path d='M90 250 l10 -10 l8 8 l-10 12Z'/><path d='M180 188 l10 -10 l8 10 l-10 8Z'/><path d='M210 280 l10 -8 l4 10Z'/></g>
    <!-- 垂下的双臂 -->
    <path d='M84 204 Q60 240 66 284 L82 290 Q80 250 102 220Z' fill='#aabdb9'/><path d='M214 204 Q238 238 232 286 L216 290 Q220 252 198 220Z' fill='#aabdb9'/>
    <g fill='#eef5f0'><path d='M62 286 l6 8 l6 -8 l6 8 l-4 6 l-14 0Z'/><path d='M214 286 l6 8 l6 -8 l6 8 l-4 6 l-14 0Z'/></g>
    <!-- 落下的盐粒 -->
    <g fill='#e6f0ec' opacity='.55'><circle cx='58' cy='240' r='1.4'/><circle cx='244' cy='226' r='1.2'/><circle cx='40' cy='270' r='1'/><circle cx='258' cy='268' r='1.4'/><circle cx='120' cy='232' r='1'/><circle cx='186' cy='260' r='1.2'/></g>
  </svg>`;

  /* ---------- 敌人：退件 ---------- */
  raw.unsent = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'>
    <defs>
      <radialGradient id='u1' cx='.5' cy='.45' r='.55'><stop offset='0' stop-color='#d9b47a' stop-opacity='.22'/><stop offset='1' stop-color='#d9b47a' stop-opacity='0'/></radialGradient>
      <linearGradient id='u2' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#f0e4c8'/><stop offset='1' stop-color='#8f7a58'/></linearGradient>
    </defs>
    <ellipse cx='150' cy='160' rx='130' ry='130' fill='url(#u1)'/>
    <!-- 由信件裹成的人形，底部散开 -->
    <path d='M96 292 Q80 240 104 190 Q110 120 150 78 Q190 120 196 190 Q220 240 204 292Z' fill='#2a251c'/>
    <g stroke='#6b5a3f' stroke-width='1.2'>
      <g fill='url(#u2)'><rect x='108' y='92' width='54' height='36' transform='rotate(-14 135 110)'/><rect x='140' y='88' width='56' height='38' transform='rotate(10 168 107)'/><rect x='88' y='132' width='58' height='40' transform='rotate(-6 117 152)'/><rect x='144' y='130' width='62' height='42' transform='rotate(9 175 151)'/><rect x='106' y='170' width='60' height='42' transform='rotate(6 136 191)'/><rect x='150' y='172' width='58' height='40' transform='rotate(-11 179 192)'/><rect x='120' y='212' width='62' height='42' transform='rotate(-5 151 233)'/><rect x='86' y='228' width='52' height='36' transform='rotate(18 112 246)'/><rect x='170' y='224' width='54' height='36' transform='rotate(-20 197 242)'/><rect x='128' y='250' width='54' height='34' transform='rotate(8 155 267)'/></g>
      <g fill='none' opacity='.6'><path d='M112 98 l24 16 l22 -18'/><path d='M146 96 l26 14 l22 -14'/><path d='M94 140 l28 16 l26 -18'/><path d='M150 138 l28 16 l24 -16'/><path d='M112 178 l26 16 l22 -16'/><path d='M156 180 l26 14 l22 -18'/><path d='M126 220 l26 16 l24 -18'/><path d='M134 256 l24 14 l20 -16'/></g>
    </g>
    <!-- 同一收件人：一枚枚朱砂邮戳 -->
    <g fill='#c63a2e' opacity='.85'><circle cx='136' cy='112' r='5'/><circle cx='168' cy='108' r='5'/><circle cx='120' cy='152' r='5'/><circle cx='174' cy='152' r='5'/><circle cx='138' cy='192' r='5'/><circle cx='178' cy='192' r='5'/><circle cx='152' cy='232' r='5'/><circle cx='204' cy='244' r='5'/><circle cx='112' cy='246' r='5'/></g>
    <!-- 顶部裂开的一只眼 -->
    <path d='M132 132 Q150 120 168 132 Q150 146 132 132Z' fill='#0c0a07' stroke='#f0e4c8' stroke-width='1.4'/>
    <circle cx='150' cy='133' r='4.5' fill='#ff6a4a'/><circle cx='150' cy='133' r='1.8' fill='#1a0605'/>
    <!-- 飘出的散信 -->
    <g fill='#f0e4c8' opacity='.8'><rect x='196' y='72' width='20' height='13' transform='rotate(24 206 78)'/><rect x='78' y='82' width='18' height='12' transform='rotate(-28 87 88)'/><rect x='222' y='128' width='18' height='12' transform='rotate(-18 231 134)'/><rect x='56' y='146' width='16' height='11' transform='rotate(30 64 151)'/><rect x='214' y='190' width='20' height='13' transform='rotate(40 224 196)'/></g>
    <g stroke='#c63a2e' opacity='.7' fill='none' stroke-width='.8'><circle cx='206' cy='78' r='3'/><circle cx='231' cy='134' r='3'/><circle cx='64' cy='151' r='3'/></g>
  </svg>`;

  /* ---------- 敌人：退潮者 ---------- */
  raw.receder = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'>
    <defs>
      <radialGradient id='r1' cx='.5' cy='.35' r='.6'><stop offset='0' stop-color='#69a7ad' stop-opacity='.28'/><stop offset='1' stop-color='#69a7ad' stop-opacity='0'/></radialGradient>
      <linearGradient id='r2' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#0a1518'/><stop offset='1' stop-color='#162e33'/></linearGradient>
    </defs>
    <ellipse cx='150' cy='160' rx='130' ry='136' fill='url(#r1)'/>
    <!-- 瘦长的剪影 -->
    <path d='M128 292 Q124 226 132 176 Q128 120 140 82 Q146 56 150 44 Q156 56 162 82 Q174 120 170 176 Q178 226 172 292Z' fill='url(#r2)'/>
    <!-- 无脸的头：只有一弯水光 -->
    <ellipse cx='150' cy='58' rx='17' ry='22' fill='#0b1518'/>
    <path d='M143 60 Q150 66 158 60' stroke='#cfe6e2' stroke-width='2' fill='none' opacity='.6'/>
    <path d='M146 52 Q150 49 154 52' stroke='#cfe6e2' stroke-width='1.4' fill='none' opacity='.35'/>
    <!-- 长得过分的双臂 -->
    <path d='M134 98 Q104 138 92 190 Q84 232 70 270' stroke='#0b1518' stroke-width='9' fill='none' stroke-linecap='round'/>
    <path d='M166 98 Q198 140 210 188 Q220 230 236 262' stroke='#0b1518' stroke-width='9' fill='none' stroke-linecap='round'/>
    <!-- 指骨般的手指 -->
    <g stroke='#0b1518' stroke-width='3' fill='none' stroke-linecap='round'><path d='M70 268 q-10 12 -16 24 M72 270 q-2 16 -4 26 M76 270 q6 12 8 24'/><path d='M236 260 q12 10 20 22 M234 262 q4 16 6 26 M230 262 q-6 12 -8 24'/></g>
    <!-- 身上挂着的溺亡者衣物 -->
    <path d='M126 104 Q150 118 176 100 L182 132 Q160 142 146 134 L138 150 L122 146 L132 130 Q118 124 126 104Z' fill='#31565c' opacity='.8'/>
    <path d='M128 168 Q150 180 174 166 L178 208 Q156 220 140 206 L128 216 L118 196 Q128 188 128 168Z' fill='#3c5e63' opacity='.65'/>
    <path d='M134 232 Q150 242 172 230 L176 276 Q160 286 150 276 L140 284 L128 266 Q136 256 134 232Z' fill='#27464b' opacity='.8'/>
    <g stroke='#a5c9c7' opacity='.35' stroke-width='1' fill='none'><path d='M134 110 l14 6 l12 -6 M140 176 l16 8 l14 -8 M140 244 l12 6 l14 -6'/></g>
    <!-- 脚下退下去的水 / 倒影 -->
    <ellipse cx='150' cy='290' rx='86' ry='9' fill='#050d10' opacity='.8'/>
    <g stroke='#b6d9d5' opacity='.22' stroke-width='1'><path d='M40 286 Q150 278 260 286'/><path d='M66 294 Q150 288 236 294'/></g>
  </svg>`;

  /* ---------- 最终敌人：潮心 ---------- */
  raw.tideheart = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 320'>
    <defs>
      <radialGradient id='q1' cx='.5' cy='.48' r='.55'><stop offset='0' stop-color='#ff6a4a' stop-opacity='.55'/><stop offset='.45' stop-color='#b3281e' stop-opacity='.2'/><stop offset='1' stop-color='#1a0605' stop-opacity='0'/></radialGradient>
      <radialGradient id='q2' cx='.45' cy='.42' r='.6'><stop offset='0' stop-color='#fff2d6'/><stop offset='.45' stop-color='#f0a050'/><stop offset='1' stop-color='#5a1a12'/></radialGradient>
      <linearGradient id='q3' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#2a0e0c'/><stop offset='1' stop-color='#090405'/></linearGradient>
    </defs>
    <circle cx='160' cy='160' r='158' fill='#070405'/>
    <circle cx='160' cy='160' r='150' fill='url(#q1)'/>
    <!-- 鲸骨般拱起的肋骨 -->
    <g fill='none' stroke='url(#q2)' stroke-width='7' opacity='.5' stroke-linecap='round'>
      <path d='M40 250 Q34 140 100 78'/><path d='M62 268 Q40 150 112 66'/><path d='M90 284 Q62 164 130 62'/>
      <path d='M280 250 Q286 140 220 78'/><path d='M258 268 Q280 150 208 66'/><path d='M230 284 Q258 164 190 62'/>
    </g>
    <!-- 垂下的触须 / 血管 -->
    <g fill='none' stroke='#5a1410' stroke-width='3' opacity='.8'>
      <path d='M118 206 Q100 260 66 292'/><path d='M140 220 Q132 270 122 306'/><path d='M160 226 Q160 270 160 310'/><path d='M180 220 Q188 270 198 306'/><path d='M202 206 Q220 260 254 292'/>
    </g>
    <g fill='none' stroke='#c63a2e' stroke-width='1.2' opacity='.5'><path d='M120 210 Q104 256 74 288'/><path d='M142 224 Q136 268 128 300'/><path d='M162 230 Q164 270 164 304'/><path d='M200 210 Q216 256 246 288'/></g>
    <!-- 肉与壳包裹的眼廓 -->
    <path d='M52 160 Q100 92 160 86 Q220 92 268 160 Q220 228 160 234 Q100 228 52 160Z' fill='url(#q3)' stroke='#6e2a20' stroke-width='4'/>
    <!-- 眼睛 -->
    <path d='M78 160 Q112 116 160 114 Q208 116 242 160 Q208 204 160 206 Q112 204 78 160Z' fill='#e8d9bc'/>
    <circle cx='160' cy='160' r='38' fill='#7d2a1c'/>
    <circle cx='160' cy='160' r='38' fill='url(#q2)' opacity='.7'/>
    <circle cx='160' cy='160' r='19' fill='#120605'/>
    <ellipse cx='148' cy='146' rx='10' ry='7' fill='#fff6e4' opacity='.85'/>
    <circle cx='176' cy='174' r='4' fill='#ffd9a0' opacity='.6'/>
    <!-- 血丝 -->
    <g stroke='#a2311f' stroke-width='1.1' fill='none' opacity='.7'><path d='M84 154 Q112 142 130 150'/><path d='M96 182 Q118 184 134 176'/><path d='M188 148 Q214 138 236 154'/><path d='M190 172 Q214 182 232 170'/><path d='M146 126 Q152 136 150 142'/><path d='M170 196 Q164 186 168 180'/></g>
    <!-- 上方滴落的盐 / 光 -->
    <g fill='#ffd9a0' opacity='.55'><circle cx='120' cy='34' r='1.6'/><circle cx='210' cy='50' r='1.2'/><circle cx='246' cy='100' r='1.4'/><circle cx='86' cy='72' r='1'/><circle cx='160' cy='26' r='1'/></g>
  </svg>`;

  var out = {};
  Object.keys(raw).forEach(function (k) { out[k] = enc(raw[k]); });
  out._raw = raw;
  root.EDEN_HORROR_ART = out;
})(typeof window !== 'undefined' ? window : globalThis);
