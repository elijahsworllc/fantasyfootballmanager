import sys
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B=os.path.join(ROOT,'src')+'/'
src=open(B+'engine-v1.html').read().split('\n')
end=src.index('/* ---------- navigation + hero ---------- */')
assert src[347].startswith('"use strict"') and src[end-1]=='}'
kept='\n'.join(src[347:end])
a='S.progress = ++done / leagues.length; if(!quiet) renderStatus();'
assert kept.count(a)==1
kept=kept.replace(a,'S.progress = ++done / leagues.length; (S.scanLog ||= []).unshift(lg.name); if(!quiet) renderStatus();')
kept=kept.replace('${Math.round(m.win*100)}% win</div>','</div>',1)
kept=kept.replace('<span class="num">${Math.round(a.conf*100)}% sure</span>','<span class="num" title="How often the projected leader outscores the other when each projection can miss by about 45%">${Math.round(a.conf*100)}% model confidence</span>',1)
ui=open(B+'ui.js').read(); ui2=open(B+'ui2.js').read()+'\n'+open(B+'ui3.js').read()+'\n'+open(B+'ui4.js').read()+'\n'+open(B+'ui5.js').read()+'\n'+open(B+'ui6.js').read()+'\n'+open(B+'ui7.js').read()+'\n'+open(B+'ui8.js').read()+'\n'+open(B+'ui9.js').read()+'\n'+open(B+'ui10.js').read()+'\n'+open(B+'ui11.js').read()+'\n'+open(B+'ui12.js').read()+'\n'+open(B+'ui13.js').read()+'\n'+open(B+'ui14.js').read()+'\n'+open(B+'weather.js').read()+'\n'+open(B+'ui15.js').read()+'\n'+open(B+'ui16.js').read()+'\n'+open(B+'ui17.js').read()+'\n'+open(B+'ui18.js').read()+'\n'+open(B+'ui19.js').read()+'\n'+open(B+'playoffs.js').read()+'\n'+open(B+'ui20.js').read()+'\n'+open(B+'ui21.js').read()+'\n'+open(B+'signals.js').read()+'\n'+open(B+'match.js').read()+'\n'+open(B+'leagues.js').read()+'\n'+open(B+'nav.js').read()+'\n'+open(B+'polish.js').read()+'\n'+open(B+'launch.js').read()+'\n'+open(B+'gotools.js').read()+'\n'+open(B+'caps.js').read()+'\n'+open(B+'ffulogo.js').read()+'\n'+open(B+'galaxy.js').read()+'\n'+open(B+'orb.js').read()+'\n'+open(B+'signin-ball.js').read()+'\n'+open(B+'jumpdeck.js').read()+'\n'+open(B+'scout.js').read()+'\n'+open(B+'ptrades.js').read()+'\n'+open(B+'powaivers.js').read()+'\n'+open(B+'porun.js').read()+'\n'+open(B+'rebuild.js').read()+'\n'+open(B+'ddd.js').read()+'\n'+open(B+'datacenter.js').read()+'\n'+open(B+'menu.js').read()+'\n'+open(B+'homepolish.js').read()+'\n'+open(B+'spectrum.js').read()+'\n'+open(B+'picks.js').read()+'\n'+open(B+'intro.js').read()+'\n'+open(B+'cinema.js').read()+'\n'+open(B+'slate.js').read()+'\n'+open(B+'weekstep.js').read()+'\n'+open(B+'offseason.js').read()+'\n'+open(B+'rookies.js').read()+'\n'+open(B+'commish.js').read()+'\n'+open(B+'scrollguard.js').read()+'\n'+open(B+'landing.js').read()+'\n'+open(B+'jump.js').read()+'\n'+open(B+'ref.js').read()
assert ui.count('\nSPACE.init();')==1
ui=ui.replace('\nSPACE.init();', '\n'+ui2+'\nSPACE.init();')
head=open(B+'head.html').read()
assert head.count('</style>\n</head>')==1
head=head.replace('</style>\n</head>', open(B+'nav.css').read()+open(B+'polish.css').read()+open(B+'launch.css').read()+open(B+'jumpdeck.css').read()+open(B+'playoffs.css').read()+open(B+'scout.css').read()+open(B+'ptrades.css').read()+open(B+'rebuild.css').read()+open(B+'offseason.css').read()+open(B+'rookies.css').read()+open(B+'commish.css').read()+open(B+'ddd.css').read()+open(B+'datacenter.css').read()+open(B+'homepolish.css').read()+open(B+'spectrum.css').read()+open(B+'picks.css').read()+open(B+'intro.css').read()+open(B+'cinema.css').read()+open(B+'slate.css').read()+open(B+'weekstep.css').read()+open(B+'smooth.css').read()+open(B+'fluid.css').read()+open(B+'galaxy.css').read()+open(B+'snap.css').read()+open(B+'jump.css').read()+'</style>\n</head>')
out=head+kept+'\n'+ui+'\n'+open(B+'snapline.js').read()+'\n'+open(B+'snap.js').read()+'\n</script>\n</body>\n</html>\n'
open(os.path.join(ROOT,'index.html'),'w').write(out)
print('ok', len(out))
