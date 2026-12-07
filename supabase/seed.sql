-- ARTÉLIA — Seed Data for Predefined Disciplines, Categories, Skills, Materials & Tools
INSERT INTO public.disciplines (slug, name, description, sort_order, is_custom, created_by) VALUES
  ('visual-art', 'Visual Art', 'Painting, mixed media, printmaking, and tactile canvas work.', 1, FALSE, NULL),
  ('illustration', 'Illustration', 'Editorial, narrative, botanical, and experimental drawing.', 2, FALSE, NULL),
  ('animation', 'Animation', 'Frame-by-frame motion, stop-motion, and generative kinetics.', 3, FALSE, NULL),
  ('photography', 'Photography', 'Fine art, architectural, editorial portraiture, and analog darkroom.', 4, FALSE, NULL),
  ('3d', '3D Art & Spatial', 'Sculptural CGI, WebGL installations, and digital materiality.', 5, FALSE, NULL),
  ('fashion', 'Fashion', 'Avant-garde draping, garment architecture, textile design, and runway work.', 6, FALSE, NULL),
  ('modelling', 'Modelling', 'Editorial, runway, movement, and visual campaign performance.', 7, FALSE, NULL),
  ('beauty-makeup', 'Beauty & Makeup', 'Editorial makeup artistry, prosthetics, hair sculpting, and look direction.', 8, FALSE, NULL),
  ('architecture', 'Architecture', 'Spatial pavilions, material studies, and urban form.', 9, FALSE, NULL),
  ('interior-design', 'Interior Design', 'Spatial curation, bespoke furniture, lighting, and tactile rooms.', 10, FALSE, NULL),
  ('music', 'Music & Sound', 'Ambient composition, electroacoustic scores, and sound art.', 11, FALSE, NULL),
  ('dance-performance', 'Dance & Performance', 'Choreography, live movement studies, stagecraft, and performance art.', 12, FALSE, NULL),
  ('graphic-design', 'Graphic Design', 'Visual identity, poster craft, publication systems, and layout.', 13, FALSE, NULL),
  ('digital-art', 'Digital Art', 'Generative systems, digital painting, and screen-based fine art.', 14, FALSE, NULL),
  ('film', 'Film & Video', 'Cinema, experimental short film, cinematography, and color grading.', 15, FALSE, NULL),
  ('crafts', 'Crafts & Ceramics', 'Hand-thrown stoneware, woodworking, weaving, metalcraft, and object making.', 16, FALSE, NULL),
  ('design', 'Design & Type', 'Editorial typography, exhibition systems, and object design.', 17, FALSE, NULL),
  ('sculpture', 'Sculpture', 'Stoneware, cast bronze, limestone, and kinetic form.', 18, FALSE, NULL),
  ('painting', 'Painting', 'Oil, acrylic, mineral pigments, and experimental canvas practice.', 19, FALSE, NULL),
  ('other', 'Other', 'Cross-disciplinary, hybrid, and emerging creative practices.', 20, FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      is_custom = FALSE,
      created_by = NULL;

INSERT INTO public.skills (slug, name, is_custom, created_by) VALUES
  ('character-design', 'Character Design', FALSE, NULL),
  ('typography', 'Typography', FALSE, NULL),
  ('motion-graphics', 'Motion Graphics', FALSE, NULL),
  ('digital-painting', 'Digital Painting', FALSE, NULL),
  ('3d-modelling', '3D Modelling', FALSE, NULL),
  ('editing', 'Editing', FALSE, NULL),
  ('video-editing', 'Video Editing', FALSE, NULL),
  ('art-direction', 'Art Direction', FALSE, NULL),
  ('styling', 'Styling', FALSE, NULL),
  ('makeup-artistry', 'Makeup Artistry', FALSE, NULL),
  ('modelling', 'Modelling', FALSE, NULL),
  ('sewing', 'Sewing', FALSE, NULL),
  ('pattern-cutting', 'Pattern Cutting', FALSE, NULL),
  ('choreography', 'Choreography', FALSE, NULL),
  ('set-design', 'Set Design', FALSE, NULL),
  ('architectural-photography', 'Architectural Photography', FALSE, NULL),
  ('editorial-systems', 'Editorial Systems', FALSE, NULL),
  ('exhibition-curation', 'Exhibition Curation', FALSE, NULL),
  ('spatial-audio', 'Spatial Audio', FALSE, NULL),
  ('zero-waste-draping', 'Zero-Waste Draping', FALSE, NULL),
  ('printmaking', 'Printmaking', FALSE, NULL),
  ('storyboarding', 'Storyboarding', FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;

INSERT INTO public.materials (slug, name, is_custom, created_by) VALUES
  ('canvas', 'Canvas', FALSE, NULL),
  ('acrylic-paint', 'Acrylic Paint', FALSE, NULL),
  ('oil-paint', 'Oil Paint', FALSE, NULL),
  ('watercolour', 'Watercolour', FALSE, NULL),
  ('clay', 'Clay', FALSE, NULL),
  ('stoneware', 'Stoneware', FALSE, NULL),
  ('wood', 'Wood', FALSE, NULL),
  ('ink', 'Ink', FALSE, NULL),
  ('fabric', 'Fabric', FALSE, NULL),
  ('metal', 'Metal', FALSE, NULL),
  ('stone', 'Stone', FALSE, NULL),
  ('paper', 'Paper', FALSE, NULL),
  ('raw-linen', 'Raw Linen', FALSE, NULL),
  ('raw-silk', 'Raw Silk', FALSE, NULL),
  ('charcoal', 'Charcoal', FALSE, NULL),
  ('limestone', 'Limestone', FALSE, NULL),
  ('bronze', 'Bronze', FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;

INSERT INTO public.tools (slug, name, is_custom, created_by) VALUES
  ('blender', 'Blender', FALSE, NULL),
  ('procreate', 'Procreate', FALSE, NULL),
  ('photoshop', 'Photoshop', FALSE, NULL),
  ('illustrator', 'Illustrator', FALSE, NULL),
  ('figma', 'Figma', FALSE, NULL),
  ('cinema-4d', 'Cinema 4D', FALSE, NULL),
  ('after-effects', 'After Effects', FALSE, NULL),
  ('premiere-pro', 'Premiere Pro', FALSE, NULL),
  ('lightroom', 'Lightroom', FALSE, NULL),
  ('clo-3d', 'CLO 3D', FALSE, NULL),
  ('rhino-3d', 'Rhino 3D', FALSE, NULL),
  ('autocad', 'AutoCAD', FALSE, NULL),
  ('touchdesigner', 'TouchDesigner', FALSE, NULL),
  ('houdini', 'Houdini', FALSE, NULL),
  ('zbrush', 'ZBrush', FALSE, NULL),
  ('ableton-live', 'Ableton Live', FALSE, NULL),
  ('logic-pro', 'Logic Pro', FALSE, NULL),
  ('max-msp', 'Max/MSP', FALSE, NULL),
  ('davinci-resolve', 'DaVinci Resolve', FALSE, NULL),
  ('glyphs-3', 'Glyphs 3', FALSE, NULL)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      is_custom = FALSE,
      created_by = NULL;
