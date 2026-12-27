/* Native cel format. Coordinates use the shared 360×480 canvas, foot pivot
   (180,456). Column 0/3/6 are the ONLY exposed frames. The original drawing
   changes on the beat; not a CSS blend, no stretching of facial landmarks. */
export const CELS={"calm":[["calm",0,0],["calm",-1,0],["calm",0,0]],"thinking":[["thinking",0,0],["thinking",1.4,0],["thinking",0,0]],"answered":[["thinking",0,0],["answered",3.2,-6],["answered",0,0]],"happy":[["answered",0,0],["happy",-1.8,-5],["happy",0,0]],"sad":[["answered",0,0],["sad",1.4,0],["sad",0,0]]};
export const FOOT={x:180,y:456};
export function celSpec(mood,col=6){const row=CELS[mood]??CELS.calm;const [pose,angle,dy]=row[col<3?0:col<6?1:2];return {pose,angle,dy};}
