# Test model for p6-media-privacy.js: building A, 4 floors x 8 units named A.F.0N (+ core, roof, podium); 2nd arg pads it to a big size.
# Test model: building A, floors 1-4, 8 units per floor named A.F.0N, plus core, roof, ground slab.
import json, struct, sys
boxes=[]  # (name, cx, cy, cz, sx, sy, sz, colorIdx)
FH=3.2
for f in range(1,5):
    for n in range(8):
        side = 0 if n<4 else 1
        i = n%4
        boxes.append((f"A.{f}.{n+1:02d}", -7.5+i*5, (f-1)*FH+FH/2+0.6, -3.2 if side==0 else 3.2, 4.8, FH-0.2, 5.6, 0))
boxes.append(("Core", 0, 4*FH/2+0.6, 0, 20, 4*FH, 0.8, 1))
boxes.append(("Roof", 0, 4*FH+0.6+0.2, 0, 21, 0.4, 13.5, 1))
boxes.append(("Podium", 0, 0.3, 0, 24, 0.6, 16, 2))
pos=[];nor=[];idx=[]
nodes=[];meshes=[];accessors=[];views=[];bin=bytearray()
def add_box(cx,cy,cz,sx,sy,sz):
    P=[];N=[];I=[]
    faces=[((1,0,0),[(1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)]),((-1,0,0),[(-1,-1,1),(-1,1,1),(-1,1,-1),(-1,-1,-1)]),
           ((0,1,0),[(-1,1,-1),(-1,1,1),(1,1,1),(1,1,-1)]),((0,-1,0),[(-1,-1,1),(-1,-1,-1),(1,-1,-1),(1,-1,1)]),
           ((0,0,1),[(1,-1,1),(1,1,1),(-1,1,1),(-1,-1,1)]),((0,0,-1),[(-1,-1,-1),(-1,1,-1),(1,1,-1),(1,-1,-1)])]
    for n,vs in faces:
        b=len(P)
        for v in vs: P.append((cx+v[0]*sx/2,cy+v[1]*sy/2,cz+v[2]*sz/2)); N.append(n)
        I+= [b,b+1,b+2,b,b+2,b+3]
    return P,N,I
mats=[{"name":"Glass","pbrMetallicRoughness":{"baseColorFactor":[0.75,0.8,0.82,1],"metallicFactor":0.1,"roughnessFactor":0.4}},
      {"name":"Concrete","pbrMetallicRoughness":{"baseColorFactor":[0.55,0.55,0.55,1],"metallicFactor":0,"roughnessFactor":0.9}},
      {"name":"Stone","pbrMetallicRoughness":{"baseColorFactor":[0.35,0.33,0.3,1],"metallicFactor":0,"roughnessFactor":1}}]
def align():
    while len(bin)%4: bin.append(0)
for name,cx,cy,cz,sx,sy,sz,m in boxes:
    P,N,I=add_box(cx,cy,cz,sx,sy,sz)
    align(); o=len(bin)
    for p in P: bin.extend(struct.pack("<3f",*p))
    views.append({"buffer":0,"byteOffset":o,"byteLength":len(P)*12,"target":34962})
    accessors.append({"bufferView":len(views)-1,"componentType":5126,"count":len(P),"type":"VEC3","min":[min(p[k] for p in P) for k in range(3)],"max":[max(p[k] for p in P) for k in range(3)]})
    pa=len(accessors)-1
    align(); o=len(bin)
    for n in N: bin.extend(struct.pack("<3f",*n))
    views.append({"buffer":0,"byteOffset":o,"byteLength":len(N)*12,"target":34962})
    accessors.append({"bufferView":len(views)-1,"componentType":5126,"count":len(N),"type":"VEC3"}); na=len(accessors)-1
    align(); o=len(bin)
    for i in I: bin.extend(struct.pack("<H",i))
    views.append({"buffer":0,"byteOffset":o,"byteLength":len(I)*2,"target":34963})
    accessors.append({"bufferView":len(views)-1,"componentType":5123,"count":len(I),"type":"SCALAR"}); ia=len(accessors)-1
    meshes.append({"name":name+"_mesh","primitives":[{"attributes":{"POSITION":pa,"NORMAL":na},"indices":ia,"material":m}]})
    nodes.append({"name":name,"mesh":len(meshes)-1})
pad = int(sys.argv[2]) if len(sys.argv)>2 else 0
align()
bin.extend(b"\0"*pad)
align()
gltf={"asset":{"version":"2.0","generator":"onyx-test"},"scene":0,"scenes":[{"nodes":list(range(len(nodes)))}],"nodes":nodes,"meshes":meshes,"materials":mats,"accessors":accessors,"bufferViews":views,"buffers":[{"byteLength":len(bin)}]}
js=json.dumps(gltf).encode()
while len(js)%4: js+=b" "
out=struct.pack("<4sII",b"glTF",2,12+8+len(js)+8+len(bin))+struct.pack("<II",len(js),0x4E4F534A)+js+struct.pack("<II",len(bin),0x004E4942)+bytes(bin)
open(sys.argv[1],"wb").write(out); print(len(out))
