-- Example with a property per dataset element, for model.onnx (see spec.vcl) and points.idx.
-- Near (0.1, 0.1) the output is at most 0.4; near (0.9, 0.9) it reaches 2.

@network
f : Tensor Real [2] -> Tensor Real [1]

@dataset
points : Vector (Tensor Real [2]) 2

near : Tensor Real [2] -> Tensor Real [2] -> Bool
near p x = forall j . p ! j - 0.1 <= x ! j <= p ! j + 0.1

-- True for points ! 0, false for points ! 1.
@property
nearPoints : Vector Bool 2
nearPoints = foreach i . forall x . near (points ! i) x => f x ! 0 <= 1.5
