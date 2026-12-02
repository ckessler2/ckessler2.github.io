"""Unit tests for runner/vehicle-abcrown's rewriting: python3 runner/test_adapter.py
(The smoke test runs it for real inside the image.)"""

import importlib.machinery
import importlib.util
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
loader = importlib.machinery.SourceFileLoader("adapter", os.path.join(HERE, "vehicle-abcrown"))
spec = importlib.util.spec_from_loader("adapter", loader)
adapter = importlib.util.module_from_spec(spec)
loader.exec_module(adapter)

QUERY = """(vnnlib-version <2.0>)
(declare-network f
  (declare-input f_X Real [2, 3])
  (declare-output f_Y Real [])
)
(assert (> f_Y 2.5))
(assert (and (<= 0.0 f_X[0, 1]) (<= f_X[1, 2] 1.0)))
(assert (<= f_X2[0] 1.0))
"""


class AddBatchDimension(unittest.TestCase):
    def setUp(self):
        self.text, self.shapes = adapter.add_batch_dimension(QUERY)

    def test_declarations(self):
        self.assertIn("(declare-input f_X real [1, 2, 3])", self.text)
        self.assertIn("(declare-output f_Y real [1])", self.text)
        self.assertEqual(self.shapes, {"f_X": ([2, 3], [1, 2, 3]), "f_Y": ([], [1])})

    def test_references(self):
        self.assertIn("(<= 0.0 f_X[0, 0, 1])", self.text)
        self.assertIn("(<= f_X[0, 1, 2] 1.0)", self.text)
        self.assertIn("(> f_Y[0] 2.5)", self.text)

    def test_other_names_untouched(self):
        self.assertIn("(<= f_X2[0] 1.0)", self.text)
        self.assertIn("(vnnlib-version <2.0>)", self.text)


class OnnxShapes(unittest.TestCase):
    """The network's own shapes, e.g. ACAS Xu's input [1, 1, 1, 5] where Vehicle declares [5]."""

    def test_acas_xu(self):
        query = """(declare-network acasXu
  (declare-input acasXu_X Real [5])
  (declare-output acasXu_Y Real [5])
)
(assert (> acasXu_Y[0] 3.99))
(assert (and (<= 0.6 acasXu_X[0]) (<= acasXu_X[4] -0.45)))
"""
        text, shapes = adapter.add_batch_dimension(query, {"acasXu": ([1, 1, 1, 5], [1, 5])})
        self.assertIn("(declare-input acasXu_X real [1, 1, 1, 5])", text)
        self.assertIn("(declare-output acasXu_Y real [1, 5])", text)
        self.assertIn("(<= acasXu_X[0, 0, 0, 4] -0.45)", text)
        self.assertIn("(> acasXu_Y[0, 0] 3.99)", text)
        result = "sat\nsat\nacasXu_X real [1, 1, 1, 5]\n1\n2\n3\n4\n5\n"
        self.assertEqual(adapter.remove_batch_dimension(result, shapes), "sat\nacasXu_X real [5]\n1\n2\n3\n4\n5\n")

    def test_matrix_shape_has_no_spaces(self):
        # Vehicle splits "NAME TYPE [SHAPE]" on spaces, so [3, 3] would not parse.
        result = "sat\ng_X real [1, 1, 3, 3]\n" + "1\n" * 9
        self.assertTrue(adapter.remove_batch_dimension(result, {"g_X": ([3, 3], [1, 1, 3, 3])}).startswith("sat\ng_X real [3,3]\n"))

    def test_image(self):
        # A 28x28 image for a network that takes [1, 1, 28, 28]: row-major indices carry over.
        query = "(declare-network c\n  (declare-input c_X Real [28, 28])\n)\n(assert (<= c_X[2, 3] 1.0))\n"
        text, _ = adapter.add_batch_dimension(query, {"c": ([1, 1, 28, 28], [1, 10])})
        self.assertIn("(<= c_X[0, 0, 2, 3] 1.0)", text)

    def test_no_batch_dimension_in_file(self):
        # The smoke test's network takes [2]: alpha-beta-CROWN still needs [1, 2].
        query = "(declare-network f\n  (declare-input f_X Real [2])\n)\n(assert (<= f_X[1] 1.0))\n"
        text, _ = adapter.add_batch_dimension(query, {"f": ([2], [1])})
        self.assertIn("(declare-input f_X real [1, 2])", text)
        self.assertIn("(<= f_X[0, 1] 1.0)", text)

    def test_wrapped_declaration(self):
        # Vehicle wraps lines at 80 columns: a long network name and a 4-D input split the shape.
        query = """(declare-network aVeryLongPedestrianDetectionNetworkName
  (declare-input aVeryLongPedestrianDetectionNetworkName_X Real
    [ 1
    , 3
    , 2
    , 2 ])
)
(assert (<= aVeryLongPedestrianDetectionNetworkName_X[0, 2,
  1, 1] 1.0))
"""
        text, shapes = adapter.add_batch_dimension(query, {"aVeryLongPedestrianDetectionNetworkName": ([1, 3, 2, 2], [1, 2])})
        self.assertIn("(declare-input aVeryLongPedestrianDetectionNetworkName_X real [1, 3, 2, 2])", text)
        self.assertIn("(<= aVeryLongPedestrianDetectionNetworkName_X[0, 2, 1, 1] 1.0)", text)
        self.assertEqual(shapes["aVeryLongPedestrianDetectionNetworkName_X"], ([1, 3, 2, 2], [1, 3, 2, 2]))

    def test_mismatched_sizes_fall_back(self):
        query = "(declare-network g\n  (declare-input g_X Real [3])\n)\n(assert (<= g_X[2] 1.0))\n"
        text, _ = adapter.add_batch_dimension(query, {"g": ([1, 4], [1, 1])})
        self.assertIn("(declare-input g_X real [1, 3])", text)
        self.assertIn("(<= g_X[0, 2] 1.0)", text)


class RemoveBatchDimension(unittest.TestCase):
    SHAPES = {"f_X": ([2], [1, 2]), "f_Y": ([1], [1, 1])}

    def test_counterexample(self):
        result = "sat\nsat\nf_X real [1, 2]\n0.5\n1\nf_Y real [1, 1]\n3\n"
        self.assertEqual(adapter.remove_batch_dimension(result, self.SHAPES),
                         "sat\nf_X real [2]\n0.5\n1\nf_Y real [1]\n3\n")

    def test_scalar(self):
        self.assertEqual(adapter.remove_batch_dimension("sat\ny real [1]\n2\n", {"y": ([], [1])}), "sat\ny real []\n2\n")

    def test_unsat_and_timeout(self):
        self.assertEqual(adapter.remove_batch_dimension("unsat\n", {}), "unsat\n")
        self.assertEqual(adapter.remove_batch_dimension("timeout", {}), "timeout\n")


class GaveUpEarly(unittest.TestCase):
    """alpha-beta-CROWN writes "timeout" when undecided; early ones are reported as undecided."""

    def test_early_timeout_is_undecided(self):
        self.assertTrue(adapter.gave_up_early("timeout\n", 3.0, []))  # default limit 360 s
        self.assertTrue(adapter.gave_up_early("timeout", 10.0, ["--timeout", "60"]))

    def test_real_timeout_and_answers(self):
        self.assertFalse(adapter.gave_up_early("timeout", 59.0, ["--timeout", "60"]))
        self.assertFalse(adapter.gave_up_early("sat\nx real [2]\n1\n2\n", 1.0, []))
        self.assertFalse(adapter.gave_up_early("unsat", 1.0, []))


class GpuArchitecture(unittest.TestCase):
    """server.arch_supported: may PyTorch's CUDA build use this GPU? (The abcrown-gpu image.)"""

    BUILT = ["sm_50", "sm_60", "sm_70", "sm_75", "sm_80", "sm_86", "sm_90"]  # CUDA 12.6 PyTorch

    def setUp(self):
        import sys

        sys.path.insert(0, HERE)
        import server

        self.supported = server.arch_supported

    def test_same_major_newer_minor(self):
        for arch in ("sm_61", "sm_52", "sm_89", "sm_86"):  # GTX 1080 Ti, GTX 980, RTX 4090, RTX 3090
            self.assertTrue(self.supported(arch, self.BUILT), arch)

    def test_too_new_or_old(self):
        for arch in ("sm_120", "sm_100", "sm_37"):  # RTX 50, B200, K80
            self.assertFalse(self.supported(arch, self.BUILT), arch)

    def test_ptx_runs_on_newer_gpus(self):
        self.assertTrue(self.supported("sm_120", [*self.BUILT, "compute_90"]))


if __name__ == "__main__":
    unittest.main()
