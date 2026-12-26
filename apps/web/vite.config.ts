import {defineConfig} from 'vite'
import tailwind from '@tailwindcss/vite'
export default defineConfig({build:{target:'es2022'},plugins:[tailwind()],server:{proxy:{'/api':'http://127.0.0.1:3001'}}})
