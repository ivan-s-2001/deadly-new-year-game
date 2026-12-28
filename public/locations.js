/* Real city landmarks are establishing views; all rooms/actions are fiction.
   One editorial mapping, independent of server room mechanics and settings. */
const location=(id,name)=>Object.freeze({id,name,asset:'scene-location-'+id});
const LOCATIONS=Object.freeze({
 square:location('square','Соборная площадь'),
 arcades:location('arcades','Мучной гостиный двор'),
 tower:location('tower','Стоялая · пожарная каланча'),
 station:location('station','Железнодорожный вокзал'),
 exchange:location('exchange','Новая хлебная биржа'),
 'old-bourse':location('old-bourse','Старая хлебная биржа'),
 theatre:location('theatre','Драматический театр'),
 volga:location('volga','Волжская набережная'),
 rink:location('rink','Площадь Дерунова'),
 fair:location('fair','Аллея Славы'),
 sailboat:location('sailboat','Бульвар Ушакова'),
 krestovaya:location('krestovaya','Крестовая улица'),
 'red-square':location('red-square','Красная площадь')
});
const MAP=Object.freeze({
 memory:'square',boxes:'arcades',risk:'tower',signal:'tower',unique:'red-square',
 auction:'exchange',estimate:'exchange',logic:'old-bourse',order:'old-bourse',
 sequence:'station',dial:'station',word:'krestovaya',receipt:'fair',bluff:'theatre',route:'volga',snowball:'rink',garland:'sailboat'
});
export function locationForRoom(room){
 const id=typeof room==='string'?room:room?.id;
 return Object.hasOwn(MAP,id)?LOCATIONS[MAP[id]]:null;
}
/* Exterior gameplay is deliberately selected only where the physical
   foreground can preserve room legibility. The same choice drives entries,
   preview/blackout and active gameplay; all remaining rooms stay interiors. */
const EXTERIOR_ROOMS=new Set(['route','boxes','auction']);
export function roomBackdrop(room){
 const id=typeof room==='string'?room:room?.id;
 const location=locationForRoom(id);
 if(id==='sequence')return 'train-station-hall';
 return EXTERIOR_ROOMS.has(id)&&location?location.asset.slice(6):(id??'quiz');
}
