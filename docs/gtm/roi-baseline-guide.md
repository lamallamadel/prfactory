# ROI Baseline Guide (V3.0)

To quantify ROI, collect baseline metrics before enabling PR Factory:
- PR cycle time (open → merge) median/P90
- CI minutes per merged PR (from CI provider)
- PR pass-first-time rate (no failed required checks)

Then compare to the same window during the POC.
V3.0 exports PR Factory-side metrics; attach CI provider metrics as annex.
