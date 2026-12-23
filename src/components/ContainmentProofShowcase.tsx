import {
  CantileveredMarginRail,
  CantileveredModeToggle,
  CantileveredSlabProvider,
  InlineSlabSlot,
  SlabCitation,
  type SlabEntry,
} from '../marrowstone/ui/index.js';

const PROOF_ENTRIES: SlabEntry[] = [
  {
    id: 'REF-01',
    category: 'OPA REGO GATE',
    title: 'Fail-Closed Tool Grant Verification',
    summary:
      'Every mutating tool invocation is evaluated out-of-band against an immutable policy bundle before execution. If any requested path falls outside the declared directory grant, the runtime halts with a non-zero exit code rather than prompting the model to self-correct.',
    code: `package marrowstone.containment

default allow_write := false

allow_write if {
  some grant in input.worker.write_grants
  glob.match(grant, ["/"], input.request.path)
  not contains(input.request.path, "..")
}`,
    source: 'POLICY/CONTAINMENT.REGO',
    version: 'GATE REV 2.0',
    tone: 'signal',
  },
  {
    id: 'REF-02',
    category: 'INVARIANT PROOF',
    title: 'Zero-Overlap Write Grant Theorem',
    summary:
      'Given k parallel synthesis workers with write grants W_1 ... W_k, deterministic mergeability holds without semantic conflict resolution if and only if pairwise intersections are empty (W_i ∩ W_j = ∅ for all i != j) and each worker passes its local contract verifier.',
    code: `∀ i ≠ j : W_i ∩ W_j = ∅
∧ ∀ i : audit(W_i) = 0
⟹ merge(W_1, ..., W_k) is order-independent`,
    source: 'MONO-001 // LEMMA 2.1',
    version: 'VERIFIED',
    tone: 'organic',
  },
  {
    id: 'REF-03',
    category: 'ATTESTATION LOCK',
    title: 'Byte-Stable Provenance Envelope',
    summary:
      'Before promotion from ephemeral worktree to main, the harness computes SHA-256 digests over modified artifacts, attaches the exact verifier CLI version, and records the telemetry hash so any regression can be replayed deterministically.',
    code: `{
  "gate": "MS-AUD-001..012",
  "exitCode": 0,
  "surfaceParity": ["daylight", "subterranean", "print"],
  "digest": "sha256:9f4b2c8e1d7a..."
}`,
    source: 'LEDGER/ATTESTATION.JSON',
    version: 'LOCK V2.0',
    tone: 'signal',
  },
];

export function ContainmentProofShowcase() {
  return (
    <CantileveredSlabProvider entries={PROOF_ENTRIES} defaultMode="cantilevered">
      <div className="ms-proof-toolbar">
        <span>
          INTERACTIVE PROOF RAIL // <strong>CANTILEVERED MARGIN SLABS</strong>
        </span>
        <CantileveredModeToggle />
      </div>

      <div className="ms-reading-slab">
        <div className="ms-reading-main ms-prose">
          <p>
            A containment harness is only load-bearing when verification occurs outside the
            probabilistic reasoning loop. Every write request emitted by a synthesis worker must
            clear an out-of-band policy boundary <SlabCitation id="REF-01" /> before a single byte
            touches the working tree. When multiple workers execute concurrently across a monorepo,
            their write grants are partitioned into strictly disjoint subtrees{' '}
            <SlabCitation id="REF-02" /> so integration remains algebraically deterministic rather
            than an ad-hoc conflict resolution exercise.
          </p>

          <p>
            Once local verification passes, the harness binds the diff, contract audit exit codes,
            and surface parity measurements into a signed attestation record{' '}
            <SlabCitation id="REF-03" />. Select any Oxblood or Phthalo citation above to cantilever
            its primary proof slab across the datum seam without dimming the prose column, switch to{' '}
            <strong>FLAT INLINE</strong> mode, or press <code>Escape</code> to retract.
          </p>

          <InlineSlabSlot ids={['REF-01', 'REF-02', 'REF-03']} />
        </div>

        <div className="ms-reading-rail">
          <CantileveredMarginRail idleLabel="SELECT [REF-01], [REF-02], OR [REF-03] IN THE PROSE COLUMN TO CANTILEVER ITS PROOF SLAB OVER THE DATUM SEAM." />
        </div>
      </div>
    </CantileveredSlabProvider>
  );
}

export default ContainmentProofShowcase;
