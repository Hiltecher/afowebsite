# Tells Blender to render on the graphics card: OptiX or CUDA on NVIDIA, otherwise whatever it finds, otherwise the processor.
import bpy
told = False
def use(S):
    global told
    kind = ''
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
            try: p.compute_device_type = kind
            except TypeError: continue
            p.refresh_devices(); mine = [d for d in p.devices if d.type == kind]
            if mine:
                for d in p.devices: d.use = d.type == kind
                S.cycles.device = 'GPU'
                try: S.cycles.denoising_use_gpu = True
                except AttributeError: pass
                if not told: print('Rendering on', mine[0].name, 'with', kind, flush=True)
                told = True; return
    except KeyError: pass
    S.cycles.device = 'CPU'
    if not told: print('No graphics card found, so this uses the processor. It works, only slower.', flush=True)
    told = True
