/* ==========================================================================
   Shower & Space Renovation — central configuration
   --------------------------------------------------------------------------
   Craftsmanship hotspots, construction layers and project stages.

   Edit this file to add a project, reposition a hotspot, or update a stage.
   Every entry has a stable id — keep ids unique.
   ========================================================================== */

window.SS_DATA = {
  hotspots: [
    {
      id: "marble-shower",
      title: "Marble-look tub and shower",
      image: "images/projects/marble-shower-tub.webp",
      alt: "Marble-look tile shower over a tub with a recessed niche and brushed nickel trim",
      service: "Bathroom renovation",
      serviceHref: "services.html#bathrooms",
      markers: [
        { id: "layout", x: 66, y: 34, title: "Large-format layout", body: "Joints are planned as a field rather than patched around the fixtures, so the tile reads calm from the doorway.", detail: "Layout planning", link: "services.html#showers" },
        { id: "head", x: 39, y: 24, title: "Fixture alignment", body: "The showerhead, valve and tub spout share a centerline on the wet wall — a small detail that makes the finished room feel intentional.", detail: "Fixture placement", link: "services.html#showers" },
        { id: "valve", x: 40, y: 77, title: "Valve height", body: "Trim is set for comfortable reach and aligned with the tile course, not cut in wherever the rough-in landed.", detail: "Trim coordination", link: "services.html#bathrooms" },
        { id: "niche", x: 6, y: 34, title: "Recessed niche", body: "The niche is framed into the wall assembly and finished with the same tile field, with edges that are set rather than glued on.", detail: "Niche construction", link: "behind-the-tile.html" },
        { id: "transition", x: 86, y: 50, title: "Wall transition", body: "Tile terminates at the door casing with a clean, straight edge and a grout line that follows the opening.", detail: "Edge finishing", link: "services.html#tile" },
      ],
    },
    {
      id: "penny-niche",
      title: "Penny niche and large-format field",
      image: "images/projects/niche-detail.webp",
      alt: "Close view of a double recessed shower niche in penny mosaic surrounded by large-format white tile",
      service: "Custom shower",
      serviceHref: "services.html#showers",
      markers: [
        { id: "niche", x: 47, y: 26, title: "Double niche", body: "Two stacked recesses give shampoo and soap separate homes, framed by the large-format field above and below.", detail: "Niche layout", link: "behind-the-tile.html" },
        { id: "penny", x: 48, y: 33, title: "Penny mosaic", body: "The mosaic turns a small recess into a focal point and follows the shelf lines without awkward cuts.", detail: "Mosaic setting", link: "services.html#showers" },
        { id: "field", x: 76, y: 47, title: "Large-format field", body: "Wide tiles mean fewer grout lines. The layout is set out from the room's focal point so cuts land at the corners.", detail: "Tile layout", link: "behind-the-tile.html#layers" },
        { id: "valve", x: 15, y: 54, title: "Valve rough-in", body: "The valve is centered on the wet wall and protected through tile work so the trim covers cleanly.", detail: "Rough-in", link: "behind-the-tile.html" },
        { id: "floor", x: 50, y: 95, title: "Floor mosaic", body: "Small-format floor tile follows the slope to the drain and adds grip underfoot.", detail: "Drainage and slope", link: "behind-the-tile.html#layers" },
      ],
    },
    {
      id: "white-kitchen",
      title: "White kitchen with green island",
      image: "images/projects/white-kitchen.webp",
      alt: "White kitchen with a green island, white subway backsplash and quartz countertops",
      service: "Kitchen renovation",
      serviceHref: "kitchens.html",
      markers: [
        { id: "backsplash", x: 20, y: 36, title: "Subway backsplash", body: "The backsplash runs continuously behind the counters, with joints aligned to the cabinet lines rather than starting at a corner.", detail: "Backsplash layout", link: "kitchens.html" },
        { id: "outlet", x: 86, y: 39, title: "Outlet cutouts", body: "Outlets are cut into the tile field with tight, even reveals and plates that sit flat against the surface.", detail: "Cutouts", link: "kitchens.html" },
        { id: "island", x: 34, y: 45, title: "Island proportions", body: "The island is sized to keep clear walkways on every side while adding prep space and a visual anchor.", detail: "Island planning", link: "kitchens.html" },
        { id: "cabinet", x: 70, y: 42, title: "Cabinet-to-tile", body: "Tile meets the cabinetry with a consistent reveal, so the transition reads as a line rather than a repair.", detail: "Transitions", link: "kitchens.html" },
        { id: "floor", x: 46, y: 70, title: "Floor transition", body: "Flooring runs into the adjacent room with a planned transition, keeping the rooms connected.", detail: "Floor transitions", link: "kitchens.html" },
      ],
    },
    {
      id: "custom-shower",
      title: "Shower in progress",
      image: "images/projects/custom-shower.webp",
      alt: "Shower under construction with large-format white tile, a penny niche and a tiled curb",
      service: "Custom shower",
      serviceHref: "services.html#showers",
      markers: [
        { id: "niche", x: 50, y: 28, title: "Niche framing", body: "The niche is built into the wall before tile, with the penny mosaic set inside and shelves planned to land on a grout line.", detail: "Niche construction", link: "behind-the-tile.html#layers" },
        { id: "curb", x: 60, y: 84, title: "Tiled curb", body: "The curb is wrapped and capped so water sheds into the pan rather than sitting on an exposed edge.", detail: "Curb detailing", link: "behind-the-tile.html" },
        { id: "drain", x: 31, y: 86, title: "Center drain", body: "The drain sits at the low point of a pitched pan; the mosaic follows the slope without lippage.", detail: "Drainage", link: "behind-the-tile.html#layers" },
        { id: "field", x: 22, y: 22, title: "Tile layout", body: "Courses are set level around the room, with cuts pushed to corners and the niche centered in the field.", detail: "Layout planning", link: "behind-the-tile.html#layers" },
        { id: "valve", x: 31, y: 49, title: "Rough-in valve", body: "The valve body is set at the right depth for the finished tile thickness, so the trim seals without adapters.", detail: "Rough-in depth", link: "behind-the-tile.html" },
      ],
    },
  ],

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
    { id: "existing", label: "Existing room", image: "images/before-after/bath-before.webp", note: "A representative before image. The actual room is documented at the walkthrough.", placeholder: true },
    { id: "demolition", label: "Demolition", image: "images/stages/demolition.svg", note: "Illustrative diagram: the existing finishes are removed and the framing and substrate are exposed.", placeholder: true },
    { id: "preparation", label: "Preparation", image: "images/projects/bathroom-floor-install.webp", note: "Preparation and layout before the finish work.", placeholder: false },
    { id: "waterproofing", label: "Waterproofing", image: "images/stages/waterproofing.svg", note: "Illustrative diagram: the waterproofing assembly is installed, including seams, corners, the niche and the pan.", placeholder: true },
    { id: "tile", label: "Tile installation", image: "images/projects/custom-shower.webp", note: "Tile in progress, including the curb and mosaic pan.", placeholder: false },
    { id: "finishing", label: "Finishing", image: "images/projects/niche-detail.webp", note: "Niche, trim and grout details at the finishing stage.", placeholder: false },
    { id: "completed", label: "Completed", image: "images/projects/marble-shower-tub.webp", note: "The finished room.", placeholder: false },
  ],
};
