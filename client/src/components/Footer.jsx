import { assets } from '../assets/uiAssets'
import { Link } from 'react-router-dom'

const Footer = () => {
    return (
        <div className=' bg-[#F6F9FC] text-gray-500/80 pt-8 px-6 md:px-16 lg:px-24 xl:px-32'>
            <div className='flex flex-wrap justify-between gap-12 md:gap-6'>
                <div className='max-w-80'>
                    <img src={assets.logo} alt="Ganeshaya Stays" width="480" height="160" className='mb-4 h-14 md:h-16' />
                    <p className='text-sm'>
                        Browse room listings, search by destination, and check availability before payment.</p>
                </div>

                <div>
                    <p className='text-lg text-gray-800 font-playfair'>EXPLORE</p>
                    <ul className='mt-3 flex flex-col gap-2 text-sm'>
                        <li><Link to='/'>Home</Link></li>
                        <li><Link to='/rooms'>Rooms</Link></li>
                        <li><Link to='/experience'>Experience</Link></li>
                        <li><Link to='/about'>About</Link></li>
                    </ul>
                </div>

            </div>
            <hr className='border-gray-300 mt-8' />
            <div className='flex flex-col md:flex-row gap-2 items-center justify-between py-5'>
                <p>© {new Date().getFullYear()} Ganeshaya Stays. All rights reserved.</p>
            </div>
        </div>
    )
}

export default Footer
