"""Klíče pro mřížku pohledů a mrknutí v Sequenceru (cesta bez pluginu).

Návod: docs/metahuman-pohled.md, cesta B. Spuštění: otevřít Level Sequence s MetaHumanem,
který má stopy Face_ControlBoard_CtrlRig a MetaHuman_ControlRig, pak Tools > Execute Python Script.

Snímky 0-44: 9 sloupců x 5 řádků, po řádcích zleva nahoře (z pohledu návštěvníka).
Snímky 45-49: mrknutí při pohledu vpřed.

Názvy ovladačů a funkcí jsou ověřené v souborech UE 5.5 (v 5.9 je zkontrolujte), skript ale zatím nikdo v editoru
nespustil. Znaménka (SIGN_*) a osy hlavy nastavte podle zkoušky v návodu.
Pracujte v kopii sekvence: skript přepíše klíče na snímcích 0-49.
"""
import unreal

COLS, ROWS = 9, 5
# krajní poloha očí na ovladači CTRL_C_eye (rozsah -1 až 1)
EYE_X, EYE_Y = 0.7, 0.6
# krajní natočení hlavy ve stupních; 0 = hlava se nehýbe
HEAD_YAW, HEAD_PITCH = 10.0, 6.0
# když se v prvním snímku nedívá vlevo nahoru, přepněte na -1
SIGN_EYE_X, SIGN_EYE_Y = 1, 1
SIGN_YAW, SIGN_PITCH = 1, 1
# která složka rotace ovladače head_ctrl otáčí hlavu do stran a nahoru/dolů
AXIS_YAW, AXIS_PITCH = "yaw", "pitch"
BLINK = [0.4, 0.85, 1.0, 0.7, 0.3]

rigs = unreal.ControlRigSequencerLibrary
sequence = unreal.LevelSequenceEditorBlueprintLibrary.get_current_level_sequence()
if not sequence:
    raise RuntimeError("Otevřete Level Sequence s MetaHumanem.")


def find(part):
    for proxy in rigs.get_control_rigs(sequence):
        if part in proxy.control_rig.get_name():
            return proxy.control_rig
    return None


face = find("Face_ControlBoard")
body = find("MetaHuman_ControlRig")
if not face:
    raise RuntimeError("V sekvenci chybí stopa Face_ControlBoard_CtrlRig.")
if not body:
    unreal.log_warning("Chybí stopa MetaHuman_ControlRig, hýbat se budou jen oči.")

total = COLS * ROWS + len(BLINK)
base = rigs.get_local_control_rig_euler_transform(sequence, body, "head_ctrl", unreal.FrameNumber(0)) if body else None
base_yaw = getattr(base.rotation, AXIS_YAW) if base else 0.0
base_pitch = getattr(base.rotation, AXIS_PITCH) if base else 0.0

for i in range(total):
    frame = unreal.FrameNumber(i)
    is_blink = i >= COLS * ROWS
    # x: -1 vlevo, 1 vpravo; y: 1 nahoře, -1 dole (z pohledu návštěvníka)
    x = 0.0 if is_blink else (i % COLS) / (COLS - 1) * 2 - 1
    y = 0.0 if is_blink else 1 - (i // COLS) / (ROWS - 1) * 2
    lid = BLINK[i - COLS * ROWS] if is_blink else 0.0

    rigs.set_local_control_rig_vector2d(
        sequence, face, "CTRL_C_eye", frame, unreal.Vector2D(x * EYE_X * SIGN_EYE_X, y * EYE_Y * SIGN_EYE_Y)
    )
    for control in ("CTRL_L_eye_blink", "CTRL_R_eye_blink"):
        rigs.set_local_control_rig_float(sequence, face, control, frame, lid)
    if base:
        rotation = unreal.Rotator(roll=base.rotation.roll, pitch=base.rotation.pitch, yaw=base.rotation.yaw)
        setattr(rotation, AXIS_YAW, base_yaw + x * HEAD_YAW * SIGN_YAW)
        setattr(rotation, AXIS_PITCH, base_pitch + y * HEAD_PITCH * SIGN_PITCH)
        value = unreal.EulerTransform(location=base.location, rotation=rotation, scale=base.scale)
        rigs.set_local_control_rig_euler_transform(sequence, body, "head_ctrl", frame, value)

unreal.log("Hotovo: snímky 0-{} mají klíče.".format(total - 1))
