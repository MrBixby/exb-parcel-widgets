import { AllDataSourceTypes, Immutable, React } from 'jimu-core'
import { MapWidgetSelector, SettingRow, SettingSection } from 'jimu-ui/advanced/setting-components'
import { DataSourceSelector } from 'jimu-ui/advanced/data-source-selector'
import { NumericInput, Option, TextInput } from 'jimu-ui'
import { Dropdown } from './dropdown'
import { FIELD_INFO, type AddressFields } from './addresses'
import { findField, type LayerField } from './fields'
import { UNITS } from './parcels'

const LAYER_TYPES = Immutable([AllDataSourceTypes.FeatureLayer])
const NONE = '__none__'

/** Map and parcel layer choices. */
export const SourceSection = ({ props, error }: { props: any, error: string }): React.ReactElement =>
  <SettingSection title='Data'>
    <SettingRow flow='wrap' label='Map'>
      <MapWidgetSelector useMapWidgetIds={props.useMapWidgetIds}
        onSelect={(ids: string[]) => { props.onSettingChange({ id: props.id, useMapWidgetIds: ids }) }} />
    </SettingRow>
    <SettingRow flow='wrap' label='Parcel layer'>
      <DataSourceSelector widgetId={props.id} types={LAYER_TYPES} useDataSources={props.useDataSources}
        mustUseDataSource isMultiple={false}
        onSelect={(useDataSources: any) => { props.onSettingChange({ id: props.id, useDataSources }) }} />
    </SettingRow>
    {error && <p role='alert' style={{ color: '#d83020' }}>{error}</p>}
  </SettingSection>

interface PickProps { label: string, value: string, fields: LayerField[], optional?: boolean, onPick: (name: string) => void }

/** A field dropdown that keeps showing, and flags, a name the layer does not have. */
export const FieldPick = ({ label, value, fields, optional, onPick }: PickProps): React.ReactElement => {
  const real = findField(fields, value)
  const missing = value ? !real : !optional
  return <div className='field-pick' style={{ width: '100%' }}>
    <Dropdown label={label} value={real ?? (value || (optional ? NONE : ''))}
      onChange={e => { onPick(e.target.value === NONE ? '' : e.target.value) }}>
      {optional && <Option value={NONE}>(none)</Option>}
      {missing && value && <Option value={value}>{`${value} (not in layer)`}</Option>}
      {fields.map(f => <Option key={f.name} value={f.name}>
        {f.alias && f.alias.toLowerCase() !== f.name.toLowerCase() ? `${f.alias} (${f.name})` : f.name}</Option>)}
    </Dropdown>
    {missing && <p role='alert' style={{ color: '#d83020', margin: '4px 0 0', fontSize: 12 }}>
      {value ? `This layer has no field named ${value}. Choose its replacement.` : 'Choose a field.'}</p>}
  </div>
}

/** A dropdown for each part of the owner and property addresses. */
export const AddressSection = ({ value, fields, onPick }: { value: AddressFields, fields: LayerField[], onPick: (key: string, name: string) => void }): React.ReactElement =>
  <SettingSection title='Parcel and address fields'>
    {FIELD_INFO.map(([key, label, optional]) => <SettingRow key={key} flow='wrap' label={label}>
      <FieldPick label={label} value={value[key]} fields={fields} optional={optional} onPick={name => { onPick(key, name) }} />
    </SettingRow>)}
  </SettingSection>

export const TextSetting = ({ label, value, onSave }: { label: string, value: string, onSave: (v: string) => void }): React.ReactElement =>
  <SettingRow flow='wrap' label={label}>
    <TextInput key={value} className='w-100' aria-label={label} defaultValue={value} onAcceptValue={v => { if (v !== value) onSave(v) }} />
  </SettingRow>

export const NumberSetting = ({ label, value, min = 0, onSave }: { label: string, value: number, min?: number, onSave: (v: number) => void }): React.ReactElement =>
  <SettingRow flow='wrap' label={label}>
    <NumericInput key={value} className='w-100' aria-label={label} min={min} defaultValue={value}
      onAcceptValue={v => { const n = Math.max(min, Number(v) || 0); if (n !== value) onSave(n) }} />
  </SettingRow>

export const UnitSetting = ({ value, onSave }: { value: string, onSave: (v: string) => void }): React.ReactElement =>
  <SettingRow flow='wrap' label='Starting unit'>
    <Dropdown label='Starting unit' value={value} onChange={e => { onSave(e.target.value) }}>
      {UNITS.map(u => <Option key={u} value={u}>{u}</Option>)}
    </Dropdown>
  </SettingRow>
