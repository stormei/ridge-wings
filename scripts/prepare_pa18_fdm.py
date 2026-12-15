"""Derive the fixed bush-wheel/150 hp FlightGear variant for standalone JSBSim.
No FlightGear Nasal/property-tree engine multiplexing runs in the browser.
Original source and licence are retained alongside the reproducible adaptation.
"""
from pathlib import Path
import xml.etree.ElementTree as E
import shutil, sys
root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1]) if len(sys.argv)>1 else root/'assets/source/flightgear-pa18'
out=root/'public/jsbsim-data/aircraft/pa18'
out.mkdir(parents=True,exist_ok=True)
def retain(name):
    p=source/name
    dest=root/'assets/source/flightgear-pa18'/name
    dest.parent.mkdir(parents=True,exist_ok=True)
    if p.resolve()!=dest.resolve(): shutil.copy2(p,dest)
    return p
def write(tree,name):
    E.indent(tree)
    tree.write(out/name,encoding='utf-8',xml_declaration=True)
tree=E.parse(retain('J3Cub.xml')); doc=tree.getroot();doc.set('name','PA-18 Bush Wheels')
retain('Systems/bushkit.xml')
doc.find('fileheader/description').text='Flightline standalone PA-18 150 hp bush-wheel adaptation of FlightGear J3Cub/PA-18. Provisional entertainment model; no manufacturer validation.'
prop=doc.find('propulsion')
for engine in prop.findall('engine')[:2]:prop.remove(engine)
engine=prop.find('engine');engine.set('file','pa18-engine')
engine.find('thruster').set('file','pa18-prop')
# Feed the selected engine directly from both wing tanks (FlightGear fuel
# transfer/collector logic requires Nasal). Discard unused fuselage collector.
for feed in engine.findall('feed'):engine.remove(feed)
for i in (0,1):E.SubElement(engine,'feed').text=str(i)
tanks=prop.findall('tank')
for tank in tanks:prop.remove(tank)
for tank in tanks[1:3]:
    tank.find('contents').text='60'
    prop.append(tank)
mass=doc.find('mass_balance');points=mass.findall('pointmass')
for i,weight in {0:0,1:180,2:25,3:25,17:71}.items():points[i].find('weight').text=str(weight)
# Keep the fixed tailwheel and bush-wheel contacts; omit skis/floats/tricycle.
ground=doc.find('ground_reactions')
for contact in list(ground)[3:]:ground.remove(contact)
for contact in ground:
    retract=contact.find('retractable')
    if retract is not None:retract.text='0'
fcs=doc.find('flight_control')
for channel in list(fcs):
    if channel.get('name')!='Flaps':fcs.remove(channel)
flaps=fcs.find('channel')
flaps.remove(flaps.find('switch'))
flaps.find('kinematic/input').text='fcs/flap-cmd-norm'
for name,value in [('fcs/flap-cmd-norm',0),('/controls/flight/flaps',0),('/sim/model/j3cub/pa-18',1),('/sim/model/pa-18/flaps',1),('/sim/model/pa-18/slats',0),('/sim/model/pa-18/junkers',0)]:
    p=E.Element('property',value=str(value));p.text=name;fcs.insert(0,p)
for system in doc.findall('system'):doc.remove(system)
external=doc.find('external_reactions')
if external is not None:doc.remove(external)
E.SubElement(doc,'system',file='pa18-controls')
doc.find('aerodynamics').set('file','pa18-aero')
write(tree,'pa18.xml')
for original,name in [('Systems/Conventional Controls.xml','pa18-controls.xml'),('J3Cub_Aeromatic_aero.xml','pa18-aero.xml'),('Engines/Lycoming O-320-A1A-D2H.xml','pa18-engine.xml'),('Engines/prop_75in_2f_NACA_15-30deg-150hp.xml','pa18-prop.xml')]:
    t=E.parse(retain(original))
    # JSBSim's engine is no longer selected via FlightGear aliases.
    for node in t.iter('property'):
        name_text=(node.text or '').strip()
        if name_text.startswith('wing-damage/'):
            node.tag='value';node.text='0'
        if name_text.startswith('gear/drag-coef['):
            node.tag='value';node.text='1.07' if name_text=='gear/drag-coef[1]' else '1'
        if node.text and node.text.strip()=='/engines/active-engine/thrust-coefficient':node.text='propulsion/engine/thrust-coefficient'
        if node.text and ('propulsion/engine[1]/' in node.text or 'propulsion/engine[2]/' in node.text):
            node.tag='value';node.text='0'
    write(t,name)
shutil.copy2(retain('copying.txt'),out/'COPYING.txt')
