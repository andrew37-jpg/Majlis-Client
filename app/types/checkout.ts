import type { Ref } from 'vue';
import type { DeliverySelection, Order } from './domain';
export interface Accessory {id:string;name:string;price?:number|string;icon?:string;description?:string}
export interface PickupOption {code:string;x?:number;y?:number;address?:string;metro?:string;hours?:string;distance?:string;note?:string;workTime?:string}
export interface LegalRow {title:string;icon?:string;note?:string;url?:string;body?:string;text?:string}
export interface CheckoutExperience {
 accessories?:Accessory[]; points?:PickupOption[]; dateLabel?:string;sourceLabel?:string;priceLabel?:string;
 recipientShort?:string;city?:string;storageDays?:number;afterText?:string;mapImage?:string;productImage?:string;
 specs?:Record<string,string>;productNote?:string;showProductLink?:boolean;
 manager?:{name?:string;online?:boolean;description?:string};shortDate?:string;successManager?:string;successDelivery?:string;
 journeyText?:string;journey?:{title:string;note?:string;date?:string}[];terms?:LegalRow[];
 paymentMethods?:{id:string;title:string;note?:string}[];senderName?:string;
}
export interface CheckoutActions {
 accessory?: (item:Accessory, add:boolean)=>Promise<unknown>;
 recipient?: (value:{recipientName:string;phone:string})=>Promise<unknown>;
 pickup?: (point:PickupOption)=>Promise<unknown>;
 payment?: (method:string)=>Promise<unknown>;
 question?: (text:string)=>Promise<string>;
 share?: (copy:boolean)=>Promise<string | void>;
 delivery?: (body:DeliverySelection)=>Promise<unknown>;
}

export type CheckoutView =
  | "checkout"
  | "product"
  | "pickup"
  | "recipient"
  | "chat"
  | "checking"
  | "failed"
  | "success";

// Delivery and payment operate on the same mounted order and lock each other.
export interface CheckoutContext {
  order: Ref<Order | null>;
  busy: Ref<boolean>;
  error: Ref<string>;
  signal: AbortSignal;
  applyOrder: (order: Order) => Promise<void>;
  change: (view: CheckoutView) => Promise<void>;
}
