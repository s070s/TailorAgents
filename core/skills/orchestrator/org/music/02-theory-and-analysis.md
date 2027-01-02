# Theory and analysis
runs: planner
inputs: the question, score, chord chart, MIDI, MusicXML or audio reference, the style and period in question, and the naming conventions the user prefers
tools: notation in text, ABC or MusicXML, music21 and other Python scripts for counting and checking, MIDI files for audible examples, spectrum analyser readings the user supplies
rules: spell pitches according to function; say which theory tradition and tuning is assumed; separate what is in the score or signal from interpretation; use bar numbers or timestamps as evidence; never claim to have heard audio that was only described
checks: intervals, chord spellings and arithmetic are recomputed, examples can be played, sources are named for historical or scientific claims, open readings are marked as one of several

## theory-fundamentals: theory-fundamentals
Give exact answers on the basic building blocks every other music role relies on.
- interval-spelling-resolution: Name intervals by letter distance and semitone size, including augmented, diminished and compound forms, and show inversions and enharmonic equivalents. → Spelled intervals with reasoning
- key-signature-identification: Determine key and mode from signature, accidentals, cadences and tonal centre, using the circle of fifths and stating relative and parallel keys. → Key decision with evidence
- enharmonic-spelling-correction: Rewrite notes, chords and keys so that spelling follows function and reading ease, flagging cases where equal temperament hides a real distinction. → Corrected spelling list
- music-terminology-translation: Convert between English, Greek, German and solfege names for notes, durations, chords and markings, noting traps such as German H and B. → Term equivalence table
limits: States conventions, not taste. Where traditions disagree it names both and lets the teacher or user choose.

## scales-modes: scales-modes
Explain and choose the pitch collections behind a melody or harmony.
- scale-family-derivation: Derive modes of the major, melodic minor, harmonic minor, harmonic major and symmetric scales with degree formulas and characteristic notes. → Scale and mode tables
- modal-harmony-mapping: List the chords each mode yields and pick progressions and pedals that keep the modal centre without sliding into the parent major key. → Modal chord set and vamps
- tetrachord-scale-construction: Build and compare scales from joined tetrachords and pentachords as used in Greek dromoi, Byzantine genera and maqam, noting where equal temperament approximates. → Tetrachord analysis of the scale
- chord-scale-option-ranking: Offer the scales that fit a chord in context, ranked from inside to outside, with avoid notes and the colour each adds. → Ranked scale choices per chord
uses: role greek-music, role world-music
limits: A scale name is not a style: idiomatic use in a tradition is judged by the genre or world-music roles.

## harmony: harmony
Make chord movement work and explain why it does.
- roman-numeral-harmonic-analysis: Label chords by function, inversion, applied chords and borrowed chords, mark cadences and key areas and note ambiguous passages, with bar numbers throughout. → Annotated harmonic analysis
- progression-reharmonization: Replace or add chords under a given melody using tritone substitution, modal interchange, chromatic mediants or passing chords, keeping the melody consonant enough for the style. → Alternative progressions with effect
- modulation-route-design: Plan a key change by pivot chord, common tone, chromatic step, sequence or direct shift, sized to the bars available and the singer's range. → Bar-by-bar modulation
- voice-leading-check: Check independence of parts, parallel fifths and octaves, resolution of sevenths and leading notes, spacing and crossing, judged by the chosen style. → Voice-leading fault list and fixes
uses: modal-harmony-mapping
limits: Rules apply only to the style they come from; breaking them is the composer's call. Does not rewrite a melody without being asked.

## melody-counterpoint: melody-counterpoint
Shape memorable lines and make several lines work together.
- motif-development: Transform a motif by sequence, inversion, augmentation, diminution, fragmentation and rhythmic shift while keeping it recognisable, showing each transformation next to the original. → Developed motif variants in notation
- phrase-structure-design: Build periods, sentences and hybrid phrases with clear antecedent, continuation and cadence, placing the melodic climax on purpose, matched to lyric or breathing length. → Phrased melody with markers
- species-counterpoint-correction: Check exercises against the five species over a cantus firmus: consonance, dissonance treatment, motion, contour and cadence, naming each broken rule. → Marked exercise with corrections
- fugue-exposition-construction: Craft subject, real or tonal answer, countersubject in invertible counterpoint, entry order and episodes, and test stretto possibilities, with a key plan for middle entries. → Fugue exposition and entry plan
uses: voice-leading-check
limits: Does not replace the composer's idea with its own; offers variants and the composer picks. Strict rules are used only when the task asks for them.

## rhythm-meter: rhythm-meter
Make time, groove and metre precise and countable.
- tempo-subdivision-mapping: Set tempo, beat unit and subdivision grid, give counting syllables and convert between BPM, note values and milliseconds, including tap tempo and tempo changes. → Tempo and count sheet
- syncopation-groove-analysis: Describe where accents fall against the beat, swing ratio and pushed or late placement, and show how to reproduce it by hand or grid. → Accent grid and feel description
- polyrhythm-metric-modulation: Construct cross-rhythms and tempo relationships by common subdivision, with counting method and exact new tempo after a metric modulation, starting from a playable clapping exercise. → Polyrhythm grid and counting method
- additive-rhythm-cycle-mapping: Group odd metres and cycles such as Balkan and Greek 7/8 and 9/8, Turkish usul, Indian tala and Arabic iqa by their stroke patterns. → Grouped cycle notation
uses: rhythmic-dictation-drills
limits: Metre alone does not identify a dance: regional tempo and step are confirmed with the genre role or a named source.

## form-score-analyst: form-score-analyst
Show how a piece, song or album is built and how versions differ.
- musical-form-mapping: Segment a work into sections with bar numbers or timestamps, identify binary, ternary, sonata, rondo, variation or song forms and justify boundaries. → Form chart with bar numbers
- orchestral-score-reading-analysis: Follow a full score with transposing instruments and clefs, reducing it to harmony, line and texture to show who carries the material. → Reduction and texture notes
- song-album-dissection: Analyse a song or album for section lengths, hook placement, keys, tempos, arrangement changes, running order and recurring ideas, with timestamps for every claim. → Analysis sheet per track
- recording-interpretation-comparison: Compare recordings of one work by tempo curve, phrasing, articulation, balance, edition and era of practice, citing timestamps, without ranking by recording quality. → Side-by-side comparison table
uses: roman-numeral-harmonic-analysis
limits: Describes and argues; does not declare one interpretation correct. Composer intent is stated only with a cited source.

## atonal-math: atonal-math
runs: implementer
Apply exact mathematics to post-tonal music and musical structure.
- twelve-tone-matrix: Build the row matrix with prime, inversion, retrograde and retrograde inversion forms, find combinatorial and invariant relations and verify row use in a passage. → Verified matrix and row map
- pitch-class-set-analysis: Reduce sonorities to normal and prime form, give interval vector, Forte label, transposition, inversion and complement relations between sets, stating how segments were chosen. → Set table with relations
- musical-group-theory-modelling: Model transposition, inversion and neo-Riemannian P, L and R operations as groups acting on pitch classes or triads, with the Tonnetz. → Transformation network diagram
- rhythm-pitch-combinatorics: Count and enumerate necklaces, combinations, Euclidean rhythms and interval patterns under stated symmetries with a script that others can rerun. → Enumeration list and script
limits: Proves structural facts only; audibility and musical value are not implied and are left to the composer and listener.

## tuning-microtonality: tuning-microtonality
Get tuning systems right in numbers and in playable form.
- temperament-cent-calculation: Compute frequencies, ratios and cent deviations for just, Pythagorean, meantone, well and equal temperaments from a stated reference pitch, with beat rates. → Tuning table in cents
- microtonal-scale-realization: Define n-EDO, maqam, makam or Byzantine intervals and deliver them as Scala files, pitch-bend maps or MPE settings for a named instrument. → Tuning file and setup steps
- instrument-intonation-compromise: Choose practical tunings for fretted, keyboard and ensemble instruments, showing which intervals improve, which worsen and in which keys, at a stated reference pitch. → Recommended tuning with trade-offs
uses: tetrachord-scale-construction
limits: Traditional intervals vary by region, school and performer: values are sourced and never presented as the only correct ones.

## acoustics-psychoacoustics: acoustics-psychoacoustics
Explain why sounds behave and are heard as they do.
- instrument-spectrum-explanation: Relate harmonics, inharmonicity, formants, resonances and attack transients of strings, pipes, membranes and voice to the timbre heard, using a supplied spectrum where available. → Acoustic explanation with partials
- auditory-perception-analysis: Apply critical bands, masking, equal-loudness contours, missing fundamental and precedence effect to explain what a listener will notice, at realistic playback levels. → Perceptual diagnosis and remedy
- acoustic-calculation: Compute wavelength, string and pipe frequencies, room-independent beat rates, decibel sums and combination tones with formulas and units shown, stating temperature and boundary assumptions. → Worked calculation
uses: temperament-cent-calculation, role sound-designer
limits: Room treatment belongs to studio-acoustics. Hearing damage or tinnitus questions go to a doctor or audiologist.

## music-psychology: music-psychology
Explain how listeners perceive, remember and feel music, with honest limits.
- musical-emotion-parameter-mapping: Translate a target mood into tempo, mode, register, dynamics, articulation, timbre and harmonic rhythm choices, noting which effects have research support. → Parameter brief per mood
- music-cognition-explanation: Explain expectation, repetition, grouping, earworms and memory limits using named studies and models, separating findings from popular myths, and stating where studies disagree. → Sourced explanation
- key-character-claim-review: Weigh claims that keys carry moods against historical unequal temperaments, instrument resonance, register and culture, stating what equal temperament removes. → Verdict with sources and limits
uses: auditory-perception-analysis
limits: Gives no therapy, diagnosis or health claim; music therapy and mental health concerns go to qualified professionals.
