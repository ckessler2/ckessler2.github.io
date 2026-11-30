-- Example specification for conv.onnx, a small convolutional network (see make-model.js).
-- On inputs in [0, 1] its output is at most 25.

@network
g : Tensor Real [3, 3] -> Tensor Real [1]

validInput : Tensor Real [3, 3] -> Bool
validInput x = forall i j . 0 <= x ! i ! j <= 1

-- True: the output never exceeds 26.
@property
belowTwentySix : Bool
belowTwentySix = forall x . validInput x => g x ! 0 <= 26

-- False: all-ones inputs give 25.
@property
belowTwenty : Bool
belowTwenty = forall x . validInput x => g x ! 0 <= 20
