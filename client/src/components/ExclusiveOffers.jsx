import Title from './Title'
import { assets } from '../assets/uiAssets'
import { optimizeCloudinaryUrl } from '../lib/images'
import exclusiveOfferCardImg1 from "../assets/exclusiveOfferCardImg1.webp";
import exclusiveOfferCardImg2 from "../assets/exclusiveOfferCardImg2.webp";
import exclusiveOfferCardImg3 from "../assets/exclusiveOfferCardImg3.webp";

const exclusiveOffers = [
  { _id: 1, title: "Find a room", description: "Browse room listings and search by destination.", image: exclusiveOfferCardImg1 },
  { _id: 2, title: "Compare options", description: "Filter and sort rooms by type and nightly price.", image: exclusiveOfferCardImg2 },
  { _id: 3, title: "Check your dates", description: "Room availability is checked before you pay.", image: exclusiveOfferCardImg3 },
];

const ExclusiveOffers = () => {
  return (
    <div className='flex flex-col px-6 md:px-16 lg:px-24 xl:px-32'>
        <div className='flex flex-col md:flex-row items-center justify-between w-full'>
            <Title align='left' title='Plan Your Stay' subTitle='Browse rooms, compare options, and check availability before payment.'/>
            <button className='group flex items-center gap-2 font-medium cursor-pointer max-md:mt-12'> Browse Rooms
                <img src ={assets.arrowIcon} alt="arrow-icons" className='group-hover:translate-x-1 transition-all'/>
            </button>
        </div>
        
    
        <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-12'>
    {exclusiveOffers.map((item)=>(
        <div key ={item._id} className='group relative flex flex-col items-start justify-between gap-1 pt-6 md:pt-8 px-4 rounded-xl text-white bg-no-repeat bg-cover bg-center' style={{backgroundImage: `url(${optimizeCloudinaryUrl(item.image, 800)})`}}>
<div>
    <p className='text-2xl font-medium font-playfair'>{item.title}</p>
    <p>{item.description}</p>
</div>
<button className='flex items-center gap-2 font medium cursor-poniter mt-4 mb-5'>
    Explore Rooms
    <img src={assets.arrowIcon} alt ="arrow-icon" className='invert group-hover:translate-x-1 transition-all'/>
</button>
        </div>
    
    ))}
        </div>
        </div>
        
    
  )
}

export default ExclusiveOffers
