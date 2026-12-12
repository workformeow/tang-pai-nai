import { ReactiveFormsModule } from '@angular/forms'
import { MarkTouchedOnSubmit } from './mark-touched-on-submit'

export * from './amount-field/amount-field'
export * from './amount-keypad'
export * from './calc-amount-field/calc-amount-field'
export * from './calc-keypad/calc-keypad'
export * from './color-field/color-field'
export * from './field-error'
export * from './icon-field/icon-field'
export * from './input-field/input-field'
export * from './name-icon-field/name-icon-field'
export * from './mark-touched-on-submit'
export * from './otp-field/otp-field'
export * from './password-field/password-field'
export * from './segmented-field/segmented-field'
export * from './select-field/select-field'
export * from './switch-field/switch-field'
export * from './textarea-field/textarea-field'
export * from './toggle-list-field/toggle-list-field'

/** Import in every component that renders a `<form [formGroup]>`, then add the fields it uses. */
export const FORM_IMPORTS = [ReactiveFormsModule, MarkTouchedOnSubmit] as const
