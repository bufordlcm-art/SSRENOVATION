/* ==========================================================================
   Shower & Space Renovation — central configuration
   --------------------------------------------------------------------------
   Construction layers and project stages.

   Edit this file to update a layer or a stage.
   Every entry has a stable id — keep ids unique.
   ========================================================================== */

window.SS_DATA = {
  /* Craftsmanship photos and markers now live in the /craftsmanship folders
     (one folder per photo, with markers.txt). Edit them with
     tools/marker-editor.html; scripts/build-projects.js turns them into
     assets/js/craft-data.js. */

  /* ----------------------------------------------------------------------
     CONSTRUCTION LAYERS — illustrative assembly, not a specification
     ---------------------------------------------------------------------- */
  layers: [
    { id: "framing", label: "Structural framing", summary: "The wall that carries the room.", detail: "Framing is checked for straightness, fastening and any changes needed for niches, benches or a new layout. Out-of-plumb walls are corrected before anything is covered." },
    { id: "substrate", label: "Substrate / backer", summary: "A stable base for the assembly.", detail: "The substrate must suit the tile, the framing and the wet area. Cement backer board or a foam backer system may be used; the manufacturer's requirements govern the installation." },
    { id: "waterproofing", label: "Waterproofing", summary: "The layer that keeps water out of the assembly.", detail: "Tile and grout are not the waterproofing. A compatible waterproofing membrane is applied over the substrate with seams, corners and penetrations detailed per the system's instructions." },
    { id: "setting", label: "Tile-setting material", summary: "Bonds tile to the substrate.", detail: "Thinset or adhesive is selected for the tile type and substrate, mixed to the manufacturer's ratio and applied with the correct notch and coverage." },
    { id: "tile", label: "Finished tile", summary: "The surface you see and live with.", detail: "Tile is set to a planned layout with consistent joints, level faces and cuts placed where they read best. Large-format tile may require back-buttering and a tiltable setting system." },
    { id: "grout", label: "Grout and finishing", summary: "The final line between surfaces.", detail: "Grout is selected for the joint width and application, packed consistently and cleaned without washing out the joint. Movement joints and sealant belong where the assembly needs them." },
  ],

  /* ----------------------------------------------------------------------
     PROJECT STAGES — use a project photo or a clearly labeled diagram; keep
     placeholder:true for any image that is not a specific project photograph.
     ---------------------------------------------------------------------- */
  stages: [
    { id: "existing", label: "Existing room", image: "images/behind-the-tile/stage-1-existing.webp", note: "A representative before image. The actual room is documented at the walkthrough.", placeholder: true },
    { id: "demolition", label: "Demolition", image: "images/behind-the-tile/stage-2-demolition.svg", note: "Illustrative diagram: the existing finishes are removed and the framing and substrate are exposed.", placeholder: true },
    { id: "preparation", label: "Preparation", image: "images/behind-the-tile/stage-3-preparation.webp", note: "Preparation and layout before the finish work.", placeholder: false },
    { id: "waterproofing", label: "Waterproofing", image: "images/behind-the-tile/stage-4-waterproofing.svg", note: "Illustrative diagram: the waterproofing assembly is installed, including seams, corners, the niche and the pan.", placeholder: true },
    { id: "tile", label: "Tile installation", image: "images/behind-the-tile/stage-5-tile.webp", note: "Tile in progress, including the curb and mosaic pan.", placeholder: false },
    { id: "finishing", label: "Finishing", image: "images/behind-the-tile/stage-6-finishing.webp", note: "Niche, trim and grout details at the finishing stage.", placeholder: false },
    { id: "completed", label: "Completed", image: "images/behind-the-tile/stage-7-completed.webp", note: "The finished room.", placeholder: false },
  ],
};
