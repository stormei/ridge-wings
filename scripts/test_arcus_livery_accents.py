import unittest
import numpy as np
from arcus_livery_accents import livery_mask

class LiveryMaskTest(unittest.TestCase):
    def test_sparse_stable_chart_bounded_accents(self):
        mask=livery_mask(1024,512)
        self.assertTrue(np.array_equal(mask,livery_mask(1024,512)))
        self.assertTrue(np.isfinite(mask).all())
        self.assertGreater(mask.max(),.9)
        self.assertGreater(np.count_nonzero(mask),100)
        self.assertLess(np.count_nonzero(mask),1024*512*.005)
        self.assertEqual(np.count_nonzero(mask[256:,512:]),0,'No underside-wing paint')
        # Body markings are confined above the existing registration and aft
        # of the cockpit, not the nose/airbrake/control surface charts.
        y,x=np.nonzero(mask[:256]>.1)
        z=-4.95+(x+.5)/1024*8.5
        height=-.55+(y+.5)/256*1.1
        self.assertTrue((z> -1.45).all() and (z< -.60).all())
        self.assertTrue((height>.08).all() and (height<.15).all())

if __name__=='__main__':unittest.main()
