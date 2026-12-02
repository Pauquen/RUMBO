import json, os
from xml.sax.saxutils import escape
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AREAS={
 "tecnologia":("Tecnología","#1FA8C9",'<path d="M22 20 8 32l14 12M42 20l14 12-14 12M37 14 27 50" />'),
 "ingenieria":("Ingeniería","#E8A33D",'<circle cx="32" cy="32" r="11"/><circle cx="32" cy="32" r="20" stroke-dasharray="7 5.2" stroke-width="7"/>'),
 "salud":("Salud","#E2625B",'<path d="M26 10h12v16h16v12H38v16H26V38H10V26h16z"/>'),
 "negocios":("Negocios","#4E9F6B",'<path d="M10 54V38M24 54V26M38 54V32M52 54V14"/><path d="M8 54h48"/>'),
 "sociales":("Sociales","#8C6BD1",'<circle cx="22" cy="22" r="8"/><circle cx="43" cy="26" r="6"/><path d="M8 52c0-11 6-18 14-18s14 7 14 18M38 52c0-8 3-13 9-13s9 5 9 13"/>'),
 "diseno":("Diseño y Arquitectura","#E26FA3",'<path d="M32 8 56 52H8z"/><circle cx="32" cy="38" r="7"/>'),
 "servicios":("Servicios","#D9803F",'<path d="M8 44h48M12 44c0-14 9-22 20-22s20 8 20 22M32 14v8M26 52h12"/>'),
}
INK="#0B2B3A"; PAPER="#FFF8EC"
def svg(w,h,body,extra=""): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" {extra}>{body}</svg>'
def w(p,s): open(os.path.join(B,p),"w",encoding="utf-8").write(s)
def glyph(a,color,sw=4): return f'<g fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{AREAS[a][2]}</g>'
for a,(n,c,_) in AREAS.items():
    w(f"assets/areas/{a}.svg",svg(64,64,glyph(a,c),f'role="img" aria-label="{n}"'))
careers=[("Ingeniería de Sistemas","U","tecnologia"),("Ciencia de Datos","U","tecnologia"),("Ingeniería de Software","U","tecnologia"),("Ciberseguridad","U","tecnologia"),
("Ingeniería Electrónica","U","ingenieria"),("Ingeniería Industrial","U","ingenieria"),("Ingeniería Civil","U","ingenieria"),("Ingeniería Mecánica","U","ingenieria"),("Ingeniería Ambiental","U","ingenieria"),("Ingeniería de Minas","U","ingenieria"),
("Medicina Humana","U","salud"),("Enfermería","U","salud"),("Psicología","U","salud"),("Odontología","U","salud"),("Nutrición y Dietética","U","salud"),
("Administración","U","negocios"),("Contabilidad","U","negocios"),("Economía","U","negocios"),("Marketing","U","negocios"),("Negocios Internacionales","U","negocios"),
("Derecho","U","sociales"),("Ciencias de la Comunicación","U","sociales"),("Educación","U","sociales"),("Trabajo Social","U","sociales"),
("Arquitectura","U","diseno"),("Diseño Gráfico","U","diseno"),
("Desarrollo de Software","T","tecnologia"),("Redes y Computación en la Nube","T","tecnologia"),("Soporte de Tecnologías de la Información","T","tecnologia"),("Diseño y Desarrollo Web","T","tecnologia"),
("Electrónica y Automatización Industrial","T","ingenieria"),("Mecatrónica Automotriz","T","ingenieria"),("Electricidad Industrial","T","ingenieria"),
("Enfermería Técnica","T","salud"),("Gastronomía","T","servicios"),("Administración de Empresas (técnica)","T","negocios"),("Contabilidad (técnica)","T","negocios"),("Logística y Operaciones","T","negocios"),("Marketing Digital y Publicidad","T","negocios"),("Turismo y Hotelería","T","servicios")]
def wrap(t,n=19):
    ws,l,out=t.split(),"",[]
    for x in ws:
        if len(l)+len(x)+1>n and l: out.append(l); l=x
        else: l=(l+" "+x).strip()
    return out+[l]
idx=[]
for i,(nm,t,a) in enumerate(careers,1):
    cid=f"C{i:02d}"; an,c,_=AREAS[a]; tipo="Carrera universitaria" if t=="U" else "Carrera técnica"
    lines="".join(f'<text x="150" y="{268+k*24}" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="700" font-size="21" fill="{INK}">{escape(s)}</text>' for k,s in enumerate(wrap(nm)))
    body=(f'<rect x="4" y="4" width="292" height="412" rx="22" fill="{PAPER}" stroke="{INK}" stroke-width="4"/>'
    f'<rect x="16" y="16" width="268" height="190" rx="14" fill="{c}" opacity=".16"/>'
    f'<path d="M16 170q40-24 80 0t80 0 80 0 28-6v42H16z" fill="{c}" opacity=".35"/>'
    f'<g transform="translate(86 36) scale(2.1)">{glyph(a,c,3.4)}</g>'
    f'<text x="28" y="40" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="700" fill="{INK}">{cid}</text>'
    f'<rect x="{150-70}" y="220" width="140" height="26" rx="13" fill="{c}"/><text x="150" y="238" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="700" fill="#fff">{escape(an.upper())}</text>'
    f'{lines}<text x="150" y="396" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="12" fill="{INK}" opacity=".7">{tipo}</text>')
    w(f"assets/cards/{cid}.svg",svg(300,420,body,f'role="img" aria-label="{escape(nm)}"'))
    idx.append({"id":cid,"nombre":nm,"tipo":tipo,"area_visual":a,"color":c,"asset":f"assets/cards/{cid}.svg"})
w("careers-index.json",json.dumps(idx,ensure_ascii=False,indent=2))
# card back
w("assets/ui/card-back.svg",svg(300,420,f'<rect x="4" y="4" width="292" height="412" rx="22" fill="{INK}" stroke="#1FA8C9" stroke-width="4"/><g fill="none" stroke="#1FA8C9" stroke-width="3" opacity=".7"><path d="M30 150q30-20 60 0t60 0 60 0 60 0"/><path d="M30 190q30-20 60 0t60 0 60 0 60 0"/><path d="M30 230q30-20 60 0t60 0 60 0 60 0"/></g><circle cx="150" cy="120" r="16" fill="#E8A33D"/><text x="150" y="330" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="800" font-size="30" fill="{PAPER}">Manantial</text>'))
# logo
w("assets/ui/logo.svg",svg(240,64,f'<path d="M32 6C20 22 12 32 12 42a20 20 0 0 0 40 0C52 32 44 22 32 6z" fill="#1FA8C9"/><path d="M22 44q10 8 20 0" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/><text x="64" y="44" font-family="Fraunces,Georgia,serif" font-weight="800" font-size="32" fill="{INK}">Manantial</text>'))
# ficha
w("assets/ui/ficha-cambio.svg",svg(64,64,f'<circle cx="32" cy="32" r="28" fill="#E8A33D" stroke="{INK}" stroke-width="4"/><circle cx="32" cy="32" r="19" fill="none" stroke="{INK}" stroke-width="2.5" stroke-dasharray="4 4"/><path d="M22 30h18l-5-5M42 36H24l5 5" stroke="{INK}" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'))
ic={"swipe-derecha":'<path d="M8 32h42M38 20l12 12-12 12"/>',"swipe-izquierda":'<path d="M56 32H14M26 20 14 32l12 12"/>',
"descarte":'<path d="M14 20h36M26 20v-6h12v6M18 20l3 34h22l3-34M28 30v16M36 30v16"/>',
"mazo":'<rect x="14" y="16" width="30" height="40" rx="5"/><path d="M22 10h28a4 4 0 0 1 4 4v34"/>',
"rescate":'<path d="M10 34a22 22 0 1 0 6-16M10 12v8h8"/><path d="M32 22v12l8 5"/>',
"catalogo":'<circle cx="28" cy="28" r="16"/><path d="m40 40 14 14"/>',
"alerta":'<path d="M32 8 58 54H6z"/><path d="M32 24v14M32 45v2"/>',
"check":'<path d="m12 34 14 14 26-30"/>',
"prediccion":'<path d="M10 46h44M18 46V30M32 46V18M46 46V26"/><circle cx="46" cy="14" r="4"/>',
"familia":'<path d="M12 28 32 10l20 18v24H12z"/><path d="M26 52V38h12v14"/>',
"whatsapp":'<path d="M32 10a22 22 0 1 0 0 44 22 22 0 0 0 10-2l10 4-4-10A22 22 0 0 0 32 10z"/><path d="M24 24c0 10 8 18 18 18l2-5-6-3-3 3c-4-2-6-4-8-8l3-3-3-6z"/>'}
for k,v in ic.items():
    w(f"assets/ui/icon-{k}.svg",svg(64,64,f'<g fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">{v}</g>',f'role="img" aria-label="{k}"'))
print(len(careers),"cartas")
