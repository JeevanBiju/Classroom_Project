import sys
import traceback
print('python', sys.version.replace('\n',' '))
try:
    import numpy as np
    print('numpy', np.__version__)
except Exception:
    print('numpy import error')
    traceback.print_exc()
try:
    import torch
    print('torch', torch.__version__)
    try:
        print('torch.cuda.is_available()', torch.cuda.is_available())
        print('torch.cuda.device_count()', torch.cuda.device_count())
    except Exception:
        print('torch.cuda query error')
        traceback.print_exc()
except Exception:
    print('torch import error')
    traceback.print_exc()
try:
    import ultralytics
    print('ultralytics', getattr(ultralytics, '__version__', 'unknown'))
except Exception:
    print('ultralytics import error')
    traceback.print_exc()
try:
    # try to import CV.detector
    import importlib
    importlib.import_module('CV.detector')
    print('CV.detector imported OK')
except Exception:
    print('CV.detector import error')
    traceback.print_exc()
print('done')
