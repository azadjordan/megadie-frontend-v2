import { createElement } from 'react';
import {
  FiAlertCircle, FiArchive, FiArrowRight, FiCheckSquare, FiClipboard,
  FiCopy, FiCreditCard, FiEye, FiFilePlus, FiFileText, FiImage, FiLoader,
  FiMapPin, FiShare2, FiMessageSquare, FiPackage, FiPlayCircle,
  FiTrash2, FiTruck, FiUserCheck, FiRotateCcw, FiCheckCircle,
} from 'react-icons/fi';

const icons = {
  'mark-shipping': FiPlayCircle,
  'reserve-stock': FiArchive,
  'mark-out-for-delivery': FiTruck,
  'mark-delivered': FiCheckCircle,
  'return-to-store': FiRotateCcw,
  'delivery-history': FiClipboard,
  'delivery-assignment': FiUserCheck,
  'create-invoice': FiFilePlus,
  'add-payment': FiCreditCard,
  'finalize-stock': FiCheckSquare,
  'open-order': FiEye,
  'send-worker': FiUserCheck,
  'view-packing': FiPackage,
  'photos-notes': FiImage,
  'review-help': FiAlertCircle,
  assignment: FiUserCheck,
  'delivery-details': FiMapPin,
  'delivery-method': FiTruck,
  'copy-summary': FiCopy,
  'share-courier': FiShare2,
  'legacy-packing': FiMessageSquare,
  'review-reports': FiClipboard,
  'delete-order': FiTrash2,
  pdf: FiFileText,
};

export default function AdminOrderActionIcon({ id, busy = false }) {
  return createElement(busy ? FiLoader : icons[id] || FiArrowRight, {
    className: 'h-4 w-4 shrink-0' + (busy ? ' animate-spin motion-reduce:animate-none' : ''),
    'aria-hidden': true,
    focusable: false,
  });
}
