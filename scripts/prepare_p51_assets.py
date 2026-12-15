"""Prepare web textures and standalone P-51 JSBSim data; retain originals."""
from pathlib import Path
import xml.etree.ElementTree as E
import shutil, re
import io
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'assets/source/flightgear-p51d'
OUT=ROOT/'public/jsbsim-data/aircraft/p51d'
OUT.mkdir(parents=True,exist_ok=True)
for path in SOURCE.rglob('*.rgb'):
    png=ROOT/'source-data/p51d-textures'/path.relative_to(SOURCE).with_suffix('.png')
    png.parent.mkdir(parents=True,exist_ok=True)
    data=path.read_bytes()
    if data[4:6]==b'\x00\x03' and data[10:12]==b'\x00\x01':
        data=data[:4]+b'\x00\x02'+data[6:]
    Image.open(io.BytesIO(data)).save(png)

aliases={
 '/gear/gear[0]/wow':'gear/unit[0]/WOW',
 '/gear/gear[1]/wow':'gear/unit[1]/WOW',
 '/gear/gear[2]/wow':'gear/unit[2]/WOW',
 '/engines/engine[0]/rpm':'propulsion/engine/engine-rpm',
 '/instrumentation/airspeed-indicator/indicated-speed-kt':'velocities/vc-kts',
 '/gear/gear/position-norm':'gear/gear-pos-norm',
 '/environment/pressure-inhg':'systems/vacuum/ambient-inhg',
 '/controls/engines/engine/throttle':'fcs/throttle-cmd-norm',
 '/controls/engines/engine/propeller-pitch':'fcs/advance-cmd-norm',
 '/controls/gear/brake-left':'fcs/left-brake-cmd-norm',
 '/controls/gear/brake-right':'fcs/right-brake-cmd-norm',
 '/engines/engine/mp-inhg':'propulsion/engine/map-inhg',
 '/engines/engine/oil-temperature-degf':'propulsion/engine/oil-temperature-degF',
 '/engines/engine/cht-degf':'propulsion/engine/cht-degF',
 '/engines/engine/rpm':'propulsion/engine/engine-rpm',
 '/engines/engine/running':'systems/engine-running',
 '/fdm/jsbsim/':'',
}
def adapted(path):
    text=path.read_text()
    for old,new in aliases.items(): text=text.replace(old,new)
    # Standalone JSBSim has its own property-tree root, not FlightGear's.
    text=re.sub(r'(?<=[>"\s])/([a-zA-Z][\w./\[\]-]*)',r'\1',text)
    text=text.replace('velocities/airspeed-kt','velocities/vc-kts')
    text=text.replace('propulsion/engine/set-running','systems/engine-running')
    for op in ('EQ','NE','LT','LE','GT','GE'):
        text=text.replace(' '+op+' ',' '+op.lower()+' ')
    root=E.fromstring(text)
    if path.name=='electrical.xml':
        for channel in list(root.findall('channel')):
            if any(word in channel.get('name','') for word in ('weapons','arming','armament','gun','bomb','rocket')):root.remove(channel)
    constants={(n.text or '').strip():n.get('value') for n in root.findall('property') if n.get('value') is not None}
    for tag in ('c1','c2','c3','c4','c5','c6','kp','ki','kd'):
        for node in root.findall('.//'+tag):
            key=(node.text or '').strip()
            if key in constants:node.text=constants[key]
    for test in root.findall('.//test'):
        if test.text: test.text='\n'.join(line.strip() for line in test.text.splitlines() if line.strip())
    if root.tag=='system':
        if path.name=='vacuum-system.xml':
            channel=root.find('channel');gain=E.Element('pure_gain',{'name':'systems/vacuum/ambient-inhg'});E.SubElement(gain,'input').text='atmosphere/P-psf';E.SubElement(gain,'gain').text=str(1/70.7262);channel.insert(0,gain)
        # FlightGear supplies these nodes before JSBSim loads. Standalone WASM
        # must declare them explicitly, including switch value references.
        refs=set(re.findall(r'(?:canopy|aircraft|controls|systems|sim|environment|engines|instrumentation|gear)/[a-zA-Z0-9_./\[\]-]+',text))
        for prop in sorted(refs):
            if prop.startswith(('canopy/','aircraft/','controls/','systems/','sim/','environment/','engines/','instrumentation/','gear/')):
                E.SubElement(root,'property',{'value':'1' if prop.endswith('/serviceable') else '0'}).text=prop
        for test in root.findall('.//test'):
            value=test.get('value','')
            if value and not re.fullmatch(r'[-+\d.eE]+',value):
                E.SubElement(root,'property',{'value':'0'}).text=value
        for node in list(root.findall('property')):
            root.remove(node);root.insert(0,node)
    # Express legacy switches as equivalent FCS functions. The bundled WASM
    # build throws while loading FGSwitch in these old system definitions.
    def operand(value):
        node=E.Element('value' if re.fullmatch(r'[-+\d.eE]+',value) else 'property')
        node.text=value
        return node
    def condition(test):
        group=E.Element('and' if test.get('logic','AND')=='AND' else 'or')
        for line in (test.text or '').splitlines():
            if not line.strip(): continue
            left,op,right=line.strip().split()
            term=E.SubElement(group,{'eq':'eq','ne':'ne','lt':'lt','le':'le','gt':'gt','ge':'ge','==':'eq','!=':'ne','<':'lt','<=':'le','>':'gt','>=':'ge'}[op.lower()])
            term.extend([operand(left),operand(right)])
            if term.tag=='ne':
                term.tag='eq';group.remove(term);neg=E.SubElement(group,'not');neg.append(term)
        for child in test.findall('test'):group.append(condition(child))
        return group[0] if len(group)==1 else group
    for parent in root.iter():
        for switch in list(parent.findall('switch')):
            component=E.Element('fcs_function',switch.attrib);fn=E.SubElement(component,'function')
            default=switch.find('default');expr=operand(default.get('value','0') if default is not None else '0')
            for test in reversed(switch.findall('test')):
                branch=E.Element('ifthen');branch.extend([condition(test),operand(test.get('value','0')),expr]);expr=branch
            fn.append(expr)
            for tag in ('output','clipto','delay'):
                for node in switch.findall(tag):component.append(node)
            parent.insert(list(parent).index(switch),component);parent.remove(switch)
    for parent in root.iter():
        for component in list(parent.findall('pure_gain')):
            gain=component.findtext('gain','1').strip()
            if re.fullmatch(r'[-+\d.eE]+',gain):continue
            replacement=E.Element('fcs_function',component.attrib);fn=E.SubElement(replacement,'function');product=E.SubElement(fn,'product');product.extend([operand(component.findtext('input').strip()),operand(gain)])
            for tag in ('output','clipto','delay'):
                for node in component.findall(tag):replacement.append(node)
            parent.insert(list(parent).index(component),replacement);parent.remove(component)
    for parent in root.iter():
        for component in list(parent):
            clip=component.find('clipto')
            if clip is None:continue
            low=clip.findtext('min','-1e10').strip();high=clip.findtext('max','1e10').strip()
            if all(re.fullmatch(r'[-+\d.eE]+',v) for v in (low,high)):continue
            name=component.get('name');component.set('name',name+'/unclipped');component.remove(clip)
            limiter=E.Element('fcs_function',{'name':name});fn=E.SubElement(limiter,'function');minimum=E.SubElement(fn,'min');minimum.append(operand(high));maximum=E.SubElement(minimum,'max');maximum.extend([operand(low),operand(name+'/unclipped')])
            for output in list(component.findall('output')):component.remove(output);limiter.append(output)
            parent.insert(list(parent).index(component)+1,limiter)
    return E.ElementTree(root)
def save(tree,name):
    E.indent(tree);tree.write(OUT/name,encoding='utf-8',xml_declaration=True)

tree=adapted(SOURCE/'p51d-jsbsim.xml');doc=tree.getroot()
for parent in doc.iter():
    for node in list(parent):
        if node.tag!='channel' and node.get('name','').startswith('systems/armament/'):
            parent.remove(node)
doc.set('name','P-51D Civilian Racing — FlightGear adaptation')
removed={'weapons-weight','MPAnimation','effects','securing','pilot','crash-detect','autothrottle','mixture-control','propulsion','autocooling'}
for system in doc.findall('system'):
    if system.get('file') in removed: doc.remove(system)
    else: save(adapted(SOURCE/'Systems'/f"{system.get('file')}.xml"),f"{system.get('file')}.xml")
controls=doc.find('flight_control');channel=E.SubElement(controls,'channel',{'name':'Standalone engine controls'})
for coefficient,axis in [('Clp','roll'),('Cmq','pitch')]:
    product=doc.find(f".//function[@name='aero/coefficient/{coefficient}']/product")
    E.SubElement(product,'property').text=f'aero/game-{axis}-damping-factor'
    E.SubElement(controls,'property',{'value':'1'}).text=f'aero/game-{axis}-damping-factor'
for control in ('throttle','mixture'):
    gain=E.SubElement(channel,'pure_gain',{'name':f'fcs/{control}-position'});E.SubElement(gain,'input').text=f'fcs/{control}-cmd-norm';E.SubElement(gain,'gain').text='1';E.SubElement(gain,'output').text=f'fcs/{control}-pos-norm'
E.SubElement(controls,'property',{'value':'1'}).text='systems/engine-running'
for point in doc.findall('mass_balance/pointmass'):
    if point.get('name')!='pilot': point.find('weight').text='0'
for i,tank in enumerate(doc.findall('propulsion/tank')):
    tank.find('contents').text='180' if i<2 else '0'
engine=doc.find('propulsion/engine')
for ref in (engine,engine.find('thruster')):
    name=ref.get('file');engine_tree=adapted(SOURCE/'Engines'/f'{name}.xml')
    if name=='Packard-V-1650-7':
        engine_tree.getroot().find('boostmanual').text='0'
        engine_tree.getroot().find('idlerpm').text='650'
    if name=='P51prop':
        # Native JSBSim's steady-state initializer uses a fixed 0.5-second
        # integration step; the legacy 50 slug-ft² value oscillates to zero.
        # Provisional numerical damping for that initializer, explicitly
        # documented; the source 50 value remains in the retained originals.
        engine_tree.getroot().find('ixx').text='500'
    save(engine_tree,f'{name}.xml')
# Preserve original controls, aerodynamic tables and exhaust thrust. Native
# JSBSim engine controls replace FlightGear's custom engine-management systems.
# FlightGear-only combat /
# tie-down force definitions are excluded from the civilian configuration.
ext=doc.find('external_reactions')
if ext is not None:
    for force in list(ext):
        if force.get('name')!='exhaust-thrust': ext.remove(force)
save(tree,'p51d.xml')
shutil.copy2(SOURCE/'COPYING',OUT/'COPYING.txt')
model=ROOT/'public/models/p51d';model.mkdir(parents=True,exist_ok=True)
shutil.copy2(SOURCE/'COPYING',model/'COPYING.txt')
shutil.copy2(SOURCE/'thumbnail.jpg',model/'selection.jpg')
shutil.copy2(SOURCE/'Sounds/p51d_rpm1.wav',ROOT/'public/audio/p51d-rpm.wav')
# Original authored normal/reflection maps, not generic glider gelcoat.
for path in (SOURCE/'Models/Effects/textures').glob('*.png'):
    shutil.copy2(path,model/path.name)
print('Prepared',len(list(OUT.glob('*.xml'))),'P-51 JSBSim files')
