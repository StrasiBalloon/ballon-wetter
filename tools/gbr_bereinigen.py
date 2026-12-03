import glob,re,math,json,sys,datetime as dt
src=sys.argv[1];out=sys.argv[2]
def hav(a,b,c,d):
    p1,p2=math.radians(a),math.radians(c);dp=p2-p1;dl=math.radians(d-b)
    h=math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2;return 2*6371.0*math.asin(math.sqrt(h))
T0=dt.datetime(2026,8,28,18,0,tzinfo=dt.timezone.utc).timestamp()
L0=(51.5577,6.9733)
teams=[]
for f in sorted(glob.glob(src+'/*.gpx')):
    s=open(f,encoding='utf-8').read();tid=f.split('/')[-1].split('_')[0]
    pts=[]
    for m in re.finditer(r'<trkpt lat="([-\d.]+)" lon="([-\d.]+)"[^>]*>(.*?)</trkpt>',s,re.S):
        e=re.search(r'<ele>([-\d.]+)',m.group(3));t=re.search(r'<time>([^<]+)',m.group(3))
        if not t:continue
        ts=dt.datetime.fromisoformat(t.group(1).replace('Z','+00:00')).timestamp()
        pts.append([ts,float(m.group(1)),float(m.group(2)),float(e.group(1)) if e else None])
    pts.sort()
    pts=[p for p in pts if p[0]>=T0]
    # Ausreisser: unplausible Geschwindigkeit
    cl=[]
    for p in pts:
        if cl:
            q=cl[-1];dtt=max(60,p[0]-q[0]);v=hav(q[1],q[2],p[1],p[2])/(dtt/3600)
            if v>100:continue
            if p[3] is not None and (p[3]>5500 or (q[3] is not None and abs(p[3]-q[3])/(dtt)>15)):p[3]=None
        elif hav(p[1],p[2],*L0)>20:continue
        cl.append(p)
    # Start: letzter Punkt vor dem ersten, der >1 km vom Startplatz entfernt ist
    i0=next((i for i,p in enumerate(cl) if hav(p[1],p[2],*L0)>1.0),None)
    if i0 is None:print(tid,'kein Start');continue
    i0=max(0,i0-1);cl=cl[i0:]
    # Landung: ab hier steht der Ballon (Bewegung < 1 km in 30 min) bis zum Ende
    k=len(cl)-1
    while k>1 and hav(cl[k][1],cl[k][2],cl[-1][1],cl[-1][2])<1.0:k-=1
    cl=cl[:k+2]
    t0=cl[0][0]
    d=hav(cl[0][1],cl[0][2],cl[-1][1],cl[-1][2])
    teams.append({'id':tid,'t0':int(t0*1000),'p':[[round((p[0]-t0)/60),round(p[1],4),round(p[2],4),None if p[3] is None else round(p[3])] for p in cl],'dist':round(d,1)})
    print(tid,len(cl),dt.datetime.utcfromtimestamp(t0).strftime('%d.%m %H:%M'),'→',dt.datetime.utcfromtimestamp(cl[-1][0]).strftime('%d.%m %H:%M'),round(d),'km',round((cl[-1][0]-t0)/3600,1),'h','max',max([p[3] for p in cl if p[3] is not None] or [0]))
teams.sort(key=lambda x:-x['dist'])
json.dump({'event':'Gordon Bennett 2026','site':{'n':'Gladbeck','lat':L0[0],'lon':L0[1]},'quelle':'GPX der Haupttracker (5 min), bereinigt','teams':teams},open(out,'w'),separators=(',',':'))
