const fieldLabel = "text-[10px] font-black uppercase tracking-widest text-textSecondary";
const actionButton = "items-center justify-center rounded-2xl py-3";
const actionLabel = "text-xs font-black uppercase tracking-widest";

export const ModalClasses = {
  panel: "border-2 border-border bg-background rounded-2xl",
  header: "flex-row justify-between items-center",
  title: "text-base font-black text-textPrimary uppercase tracking-wider flex-shrink",
  closeButton: "p-1",

  loading: "py-10 items-center justify-center",
  emptyState: "py-6 items-center",
  formFields: "space-y-4",
  formField: "mt-3",
  input: "border border-border rounded-xl px-4 py-2.5 text-sm font-bold text-textPrimary bg-backgroundLight",
  fieldLabel: `${fieldLabel} mb-1.5`,
  fieldLabelBase: fieldLabel,

  actionRow: "mt-6 flex-row space-x-3",
  actionButton,
  secondaryButton: `${actionButton} border border-border bg-backgroundLight`,
  primaryActionLabel: `${actionLabel} text-background`,
  secondaryActionLabel: `${actionLabel} text-textSecondary`,

  selectionCard: "border rounded-xl px-3.5 py-2.5 mr-2",
  selectionCardTitle: "text-xs font-black",
  selectionCardDetail: "text-[9px] mt-0.5 font-bold",
  selectionPill: "border rounded-full px-3 py-1.5",
  selectedOption: "border-textPrimary bg-backgroundDark",
  unselectedOption: "border-border bg-backgroundLight",

  warningPanel: "border-2 border-warning/30 bg-warning/5 rounded-2xl p-4 flex-row items-start",
  warningTitle: "text-[10px] font-black uppercase tracking-wider mb-1",
  warningText: "text-textSecondary text-[11px] font-bold leading-relaxed",

  sheetPanel: "bg-background border-t border-borderLight rounded-t-3xl p-6 pb-12",
  sheetHeader: "flex-row items-center justify-between mb-6",
  sheetTitle: "text-textPrimary font-black text-lg tracking-wider uppercase",
  sheetFieldLabel: "text-textSecondary text-xs uppercase tracking-wider font-bold mb-2",
  sheetActionButton: "bg-backgroundDark rounded-2xl py-4 items-center justify-center flex-row",
  sheetActionLabel: "text-background font-bold text-xs uppercase tracking-wider mr-2",
} as const;
