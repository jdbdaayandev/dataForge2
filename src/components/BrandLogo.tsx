export default function BrandLogo({size=26}:{size?:number}) {
 return <img src={`${import.meta.env.BASE_URL}branding/logo-icon.png`} alt="DataForge" draggable={false} style={{width:size,height:size,objectFit:"contain",flexShrink:0}}/>;
}
