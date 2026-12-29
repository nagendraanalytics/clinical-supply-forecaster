# Clinical supply forecaster

Works out how many drug kits to make and ship so that no patient is turned away and as little as possible is thrown out.

- **Demand:** patients enrol over time, visit on a fixed schedule and are given kits, with dropout and several arms.
- **Supply chain:** batches reach a depot, sites reorder from it, shipments take time to arrive, and kits expire with the oldest used first.
- **Many runs:** enrolment and dropout differ each time, so the answer comes with a worst case, not just an average.
- **Comparing plans:** a fixed site buffer against ordering to forecast, plus overage, shelf life, shipping time and batch count.
- **Cost:** what reaches patients, what goes out of date, what is left on the shelf, and shipping.

Everything runs in the browser. There is no server, no key and no network access. **Every number you see first is made up.** The currency setting changes the symbol only; it does not convert.

## Checks

The tests compare the expected kits with a closed-form calculation and a 400,000-patient simulation in numpy, the enrolment ramp and demand peak with the same reference, and the supply mechanics with hand-worked cases: one patient at one site gets exactly the kits the schedule says, nothing can be given out before the first shipment arrives, and nothing is created or lost.

## Limits

Proof of concept, not validated. No country-level depots or import rules, no returns or reuse between sites, no partial kits or titration, no cold-chain failures, no manufacturing delays or failed batches, and the same shelf life for every batch.

## Change it

    python3 build.py                 # joins src/ into index.html
    node --test "tests/*.mjs"        # runs the checks
    python3 tests/make_reference.py  # rebuilds the reference numbers (needs numpy)

GitHub Pages serves `index.html` from the main branch.
