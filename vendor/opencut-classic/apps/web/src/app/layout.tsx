import {ThemeProvider} from 'next-themes';
import './globals.css';
import './xeno.css';
import {Toaster} from '../components/ui/sonner';
import {TooltipProvider} from '../components/ui/tooltip';
import {baseMetaData} from './metadata';
import {I18nProvider} from '../i18n';
const DESCRIPTION='Free local-first video editor with a full timeline, text-based editing and an AI assistant you can review.';
export const metadata={...baseMetaData,title:'Elite Editor',description:DESCRIPTION,icons:{icon:'/elite-mark.svg'},openGraph:{title:'Elite Editor',description:DESCRIPTION},twitter:{title:'Elite Editor',description:DESCRIPTION}};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="es" suppressHydrationWarning><body className="xeno font-sans antialiased"><ThemeProvider attribute="class" defaultTheme="dark" disableTransitionOnChange><TooltipProvider><I18nProvider><Toaster/>{children}</I18nProvider></TooltipProvider></ThemeProvider></body></html>;}
