# Vid2Plot Desmos formula-packing analysis

## Current result

The current live preview reuses the existing `clipExpressions()` exporter. Its default chunk size is:

```ts
min(40, floor(min(9800, budget) / pointsPerFrame))
```

For the matched workload (`budget=9000`, `pointsPerFrame=1500`, `frames=96`), that is `6` frames per packed chunk. A 96-frame clip therefore becomes 16 independent packed chunks. Each chunk contributes two packed coordinate lists, slider/length helpers, and one dependent curve expression per effective contour slot. The measured synthetic workload produced **1,570 expressions** and **2,370,900 formula characters**.

This explains why the expression count is much higher than the prior approximately-183-expression result: the current policy chooses the chunk size from the point budget, then repeats the per-chunk expression scaffolding 16 times. The count is not caused by the slider update itself.

## Why simply using fewer chunks is not enough

`packClipChunk()` also divides the formula budget by the number of frames in the chunk. Increasing a chunk from six frames to 32 or 48 frames lowers the per-frame allocation and can discard or resample more points. That would make the expression count smaller by reducing fidelity, which is explicitly not an acceptable optimization.

A compact implementation must separate these two concerns:

1. **Storage/list safety:** split coordinate lists only where the Desmos list-size constraint requires it.
2. **Expression topology:** keep one stable dependent expression per contour slot and select the frame through indexed packed data, rather than creating a complete expression scaffold for every small chunk.

The target approximately-183 result is consistent with a topology close to one pair of packed coordinate-list expressions per stable slot plus a small number of frame/length helper expressions. It should not be achieved by lowering the 1,500-point frame budget or dropping contour slots.

## Recommended refactor

Create a separate `livePackedExpressions()` builder rather than changing copy/share export in place. It should:

- Preserve the exact open-polyline interpolation used by the current exporter.
- Preserve `0/0` contour gaps and open ends.
- Assign contours to stable slots across all frames.
- Store per-frame offsets/lengths in packed lists so a single `f` slider selects the frame.
- Emit a stable expression set once, with one expression ID per slot.
- Return formula count, character count, and a per-frame point-count audit.
- Reject a candidate if any matched frame has fewer retained points than the existing packed-polyline baseline.

The existing `clipExpressions()` path should remain the independent copy/share export implementation until a matched browser benchmark proves the new live topology equivalent and faster.

## Decision gate

Do not adopt a compact topology merely because it has fewer expressions. Retain it only when all of the following hold:

- Same 96-frame sequence and same 400px / 24-FPS / 9,000-budget / 1,500-points / 96-slot settings.
- Same NaN gaps, open-line behavior, and no polygon expressions.
- Formula count and characters are recorded.
- Browser benchmark records completed updates and Chrome compositor-frame timestamps.
- The matched visible-update metric improves materially without reducing retained points.

The current benchmark confirms that per-frame formula recreation is no longer occurring: the expression count remains constant after initialization while only the slider expression is updated. Therefore, reducing expression topology is the next meaningful experiment; adding expressions or changing JavaScript call timing is not.

## Implemented compact live topology

`liveClipExpressions()` now implements the storage/topology separation without changing `clipExpressions()`. It runs the same chunk-local contour sorting, resampling, point allocation, NaN filling, and pairwise parametric interpolation as the independent export path. The coordinate lists remain split into six-frame storage chunks at the 9,000-point / 1,500-points-per-frame workload, keeping every list within the existing limit.

Instead of emitting one curve expression per slot per chunk, the live builder emits one expression per global contour-slot rank. Each expression is the sum of chunk branches, with each complete parametric branch restricted to its own global slider interval. Missing contour slots remain NaN-filled. This preserves open lines, contour gaps, slot ranking, and retained points while removing repeated expression scaffolding.

For the matched 96-frame / 96-slot workload, the live graph is now **130 expressions** rather than 1,570:

```text
2 control expressions + 16 chunks × 2 coordinate lists + 96 gated slot expressions = 130
```

The approximately-183 target is therefore a workload-dependent upper range, not a fixed requirement: with more effective contour slots or a different chunk count the same topology can land near 183. Copy/share export continues to use `clipExpressions()` independently.

The focused formula audit covers 12, 40, 41, 100, and 130-frame clips, chunk boundaries, open parametric lines, NaN-filled missing contour slots, no `polygon()` expressions, and every tested slider position. All 43 tests pass after the compact builder was added.

## Matched Chromium sweep

The compositor benchmark was run against the same synthetic 96-frame, 24-FPS, 400-pixel-wide clip with the expression panel collapsed. Each row reports the range across single and batch update modes; `changed/s` is the visible whole-page bitmap-change proxy from `Page.screencastFrame`, not a Desmos-only paint counter.

| points/frame | curve tolerance | expressions | formula characters | initial registration | completed updates/s | changed visible bitmaps/s |
|---:|---:|---:|---:|---:|---:|---:|
| 750 | 0.30 | 114 | 1.128M | 305–344 ms | 23.28–23.34 | 26.24–26.91 |
| 1,000 | 0.30 | 120 | 1.594M | 349–363 ms | 22.96–23.10 | 26.39–26.52 |
| 1,500 | 0.15 | 130 | 2.374M | 402–412 ms | 23.00–23.03 | 26.47–26.58 |
| 1,500 | 0.30 | 130 | 2.372M | 412–424 ms | 22.90–23.14 | 26.43–26.62 |
| 1,500 | 0.60 | 130 | 2.383M | 423–423 ms | 22.85–23.07 | 26.41–26.67 |
| 2,000 | 0.30 | 146 | 3.595M | 470–485 ms | 22.89–23.26 | 26.36–26.82 |

The compact topology is a substantial improvement over the earlier 1,570-expression run, which completed only about 15–16 updates per second under the same general workload. The new path is close to the 24-FPS application target, but the completed-update rate in these runs remained just below 24. The compositor proxy was above 24 per second, but it includes the whole page and cannot establish true Desmos-only painted-frame delivery. The implementation therefore does **not** claim verified 24-FPS visible Desmos playback.

There is no sharp quality-safe point-budget or tolerance threshold in this sweep. Lowering points/frame from 1,500 to 750 reduced registration work and formula size, but it is a visual-quality change and was not adopted. Tolerance changes from 0.15 to 0.60 barely changed expression topology or playback rate because the dominant cost is the packed formula graph, not tracing. The existing 1,500-point / 0.30-tolerance default remains the appropriate quality-preserving setting.

## Bottleneck profile

The profiled 1,500-point / 0.30-tolerance compact graph contained:

- 32 coordinate-list expressions containing 1,730,607 characters, about 73% of the 2,372,340-character graph. These are parsed and retained during initial registration but are not recreated during playback.
- 96 gated slot expressions containing 641,726 characters, about 27% of the graph. These are the dynamic dependency graph touched when `f` changes.
- 2 control expressions (`f` and `K`) containing 7 characters.

Each of the 96 dynamic slot expressions contains up to 16 restricted chunk branches. At a slider change, Desmos must evaluate the restrictions, perform dynamic list indexing for both coordinates and both interpolation endpoints, and assemble the parametric list for every active slot. In the worst-case topology this is approximately 1,536 gated branches and roughly 6,144 coordinate endpoint lookups per slider evaluation, even though only one chunk interval contributes visible values. This repeated gated-branch/list-index evaluation is the specific playback bottleneck exposed by the compact graph; the JavaScript `setExpression`/`setExpressions` API call is not.

The two update modes had nearly identical median API times in the profiled baseline (about 2.8–2.9 ms), while the graph still required about 23 completed updates per second. Batch `setExpressions` remains opt-in because it does not remove the dependent Desmos evaluation work. The large coordinate lists explain initial registration cost; the gated slot expressions explain the recurring frame-evaluation cost.
