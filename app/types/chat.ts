import type { OrderMessage } from './api';
export interface ChatPresentation {managerName?:string;managerNote?:string;replyNote?:string;attachments?:boolean}
export type ChatMessage = Omit<Partial<OrderMessage>, "text"> & {text?: string | null} & {id?:string;kind?:string;dayLabel?:string;timeLabel?:string;readLabel?:string;isRead?:boolean;localImage?:string};
export interface GeneralConversation {intro?:string;messages?:ChatMessage[];presentation?:ChatPresentation;send?: (text:string)=>Promise<ChatMessage>}
