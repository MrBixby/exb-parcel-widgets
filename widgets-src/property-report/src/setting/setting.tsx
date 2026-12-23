import { AllDataSourceTypes, Immutable, React } from 'jimu-core'
import type { AllWidgetSettingProps } from 'jimu-for-builder'
import { SettingRow, SettingSection } from 'jimu-ui/advanced/setting-components'
import { DataSourceSelector } from 'jimu-ui/advanced/data-source-selector'
import { Button, Checkbox, Label, Option, TextArea, TextInput } from 'jimu-ui'
import { Dropdown } from '../../../shared/dropdown'
import { useParcelLayer } from '../../../shared/fields'
import { AddressSection, FieldPick, NumberSetting, TextSetting } from '../../../shared/setting-parts'
import { DEFAULT_LOGO_WIDTH, FORMATS, isAddress, LABEL_CONTENTS, type ReportField } from '../../../parcel-report/src/config'
import { DEFAULT_PADDING, MAP_TEXT_SIZES, mapNote, paddingFor, type Padding } from '../config'

const checkRow = { display: 'flex', gap: 6, alignItems: 'center', margin: 0 }
const SAMPLE_ACRES = [0.25, 1, 2, 5, 10, 20, 40, 80]

/** How much area shows around the parcel, by parcel size, with a preview of the result. */
const PaddingSettings = ({ value, onSave }: { value: Padding, onSave: (p: Padding) => void }): React.ReactElement => {
  const edit = (key: keyof Padding) => (v: number): void => { onSave({ ...value, [key]: v }) }
  return <React.Fragment>
    <p style={{ fontSize: 12, marginTop: 8 }}>Area around the parcel: extra width and height in percent of the parcel's size. 100% shows the parcel at about half the map's size; 25% fills most of the map. Parcels between the two sizes change gradually.</p>
    <NumberSetting label='Small parcels: up to (acres)' value={value.smallAcres} onSave={edit('smallAcres')} />
    <NumberSetting label='Small parcels: extra area (%)' value={value.smallPadding} onSave={edit('smallPadding')} />
    <NumberSetting label='Large parcels: from (acres)' value={value.largeAcres} onSave={edit('largeAcres')} />
    <NumberSetting label='Large parcels: extra area (%)' value={value.largePadding} onSave={edit('largePadding')} />
    <table style={{ fontSize: 12, width: '100%', marginBottom: 8 }} aria-label='Extra area by parcel size'>
      <thead><tr><th style={{ textAlign: 'left' }}>Parcel</th><th style={{ textAlign: 'right' }}>Extra area</th><th style={{ textAlign: 'right' }}>Parcel fills</th></tr></thead>
      <tbody>{SAMPLE_ACRES.map(a => {
        const p = paddingFor(a, value)
        return <tr key={a}><td>{a} acres</td><td style={{ textAlign: 'right' }}>{Math.round(p)}%</td><td style={{ textAlign: 'right' }}>{Math.round(100 / (1 + p / 100))}%</td></tr>
      })}</tbody>
    </table>
  </React.Fragment>
}
const TYPES = Immutable([AllDataSourceTypes.FeatureLayer])

const Setting = (props: AllWidgetSettingProps<any>): React.ReactElement => {
  const { id, config, onSettingChange } = props
  const { layer, error } = useParcelLayer(props.useDataSources)
  const save = (next: any): void => { onSettingChange({ id, config: next }) }
  const set = (key: string, value: unknown): void => { save(config.set(key, value)) }
  const fields: ReportField[] = config.fields.asMutable ? config.fields.asMutable({ deep: true }) : config.fields

  const change = (i: number, part: Partial<ReportField>): void => { set('fields', fields.map((f, n) => n === i ? { ...f, ...part } : f)) }
  const move = (i: number, by: number): void => {
    const next = [...fields]
    next.splice(i + by, 0, next.splice(i, 1)[0])
    set('fields', next)
  }

  return (
    <div className='property-report-setting'>
      <SettingSection title='Data'>
        <SettingRow flow='wrap' label='Property table (the one the app searches)'>
          <DataSourceSelector widgetId={id} types={TYPES} useDataSources={props.useDataSources} mustUseDataSource isMultiple={false}
            onChange={(useDataSources: any) => { onSettingChange({ id, useDataSources }) }} />
        </SettingRow>
        <p style={{ fontSize: 12 }}>The report is for the record selected in this table, for example by the app's Search widget.</p>
        {error && <p role='alert' style={{ color: '#d83020' }}>{error}</p>}
      </SettingSection>
      {layer && <AddressSection value={config.addressFields} fields={layer.fields}
        onPick={(key, name) => { save(config.setIn(['addressFields', key], name)) }} />}
      {layer && <SettingSection title='Report contents'>
        <p style={{ fontSize: 12 }}>Printed two to a row, left then right, in this order. Full-width text goes at the end.</p>
        {fields.map((f, i) => <fieldset key={i} aria-label={`Report item ${i + 1}`}
          style={{ border: '1px solid rgba(128,128,128,.5)', padding: 8, margin: '0 0 8px', display: 'grid', gap: 6 }}>
          <TextInput key={f.label} aria-label='Printed label' defaultValue={f.label} onAcceptValue={v => { if (v !== f.label) change(i, { label: v }) }} />
          <Dropdown label='Format' value={f.format} onChange={e => { change(i, { format: e.target.value }) }}>
            {FORMATS.map(([value, label]) => <Option key={value} value={value}>{label}</Option>)}
          </Dropdown>
          {!isAddress(f.format) && <FieldPick label='Field' value={f.name} fields={layer.fields} onPick={name => { change(i, { name }) }} />}
          <div style={{ display: 'flex', gap: 4 }}>
            <Button size='sm' disabled={i === 0} aria-label={`Move ${f.label} up`} onClick={() => { move(i, -1) }}>Up</Button>
            <Button size='sm' disabled={i === fields.length - 1} aria-label={`Move ${f.label} down`} onClick={() => { move(i, 1) }}>Down</Button>
            <Button size='sm' aria-label={`Remove ${f.label}`} onClick={() => { set('fields', fields.filter((_, n) => n !== i)) }}>Remove</Button>
          </div>
        </fieldset>)}
        <Button className='w-100' onClick={() => { set('fields', [...fields, { name: '', label: 'New field', format: 'text', extra: false }]) }}>Add field</Button>
      </SettingSection>}
      <SettingSection title='Report'>
        <TextSetting label='Title' value={config.title} onSave={v => { set('title', v) }} />
        <NumberSetting label='Tax year, for {year} and {prior} in labels' value={config.taxYear} onSave={v => { set('taxYear', v) }} />
        <TextSetting label='Logo image address (blank for built-in)' value={config.logoUrl} onSave={v => { set('logoUrl', v.trim()) }} />
        <NumberSetting label='Logo width on the page (inches, up to 2.45)' value={config.logoWidth ?? DEFAULT_LOGO_WIDTH} onSave={v => { set('logoWidth', v) }} />
        <TextSetting label='Property state when blank' value={config.siteDefaultState} onSave={v => { set('siteDefaultState', v) }} />
        <SettingRow flow='wrap' label='Disclaimer'>
          <TextArea key={config.disclaimer} className='w-100' aria-label='Disclaimer' height={120} defaultValue={config.disclaimer}
            onAcceptValue={v => { if (v !== config.disclaimer) set('disclaimer', v) }} />
        </SettingRow>
      </SettingSection>
      <SettingSection title='Report map'>
        <p style={{ fontSize: 12 }}>A property gets a map when its parcel number is found in the parcel layer. Otherwise its report has no map. Leave the web map blank for no maps at all.</p>
        <TextSetting label='Web map item ID' value={config.webMapId} onSave={v => { set('webMapId', v.trim()) }} />
        <TextSetting label='Web map portal (blank for this portal)' value={config.webMapPortal} onSave={v => { set('webMapPortal', v.trim().replace(/\/+$/, '')) }} />
        <TextSetting label='Parcel layer address (…/FeatureServer/0)' value={config.parcelLayerUrl} onSave={v => { set('parcelLayerUrl', v.trim()) }} />
        <TextSetting label='Parcel number field in that layer' value={config.parcelLayerField} onSave={v => { set('parcelLayerField', v.trim()) }} />
        <NumberSetting label='Imagery year (0 to leave it out of the note)' value={config.imageryYear ?? 0} onSave={v => { set('imageryYear', v) }} />
        <p style={{ fontSize: 12 }}>Printed under the map: "{mapNote({ taxYear: config.taxYear, imageryYear: config.imageryYear ?? 0 })}" The tax roll year is the Tax year above.</p>
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.labelsOn !== false} onChange={e => { set('labelsOn', e.target.checked) }} /> Label the parcel</Label></SettingRow>
        <SettingRow flow='wrap' label='Parcel label text'>
          <Dropdown label='Parcel label text' value={config.labelContent ?? 'number'} onChange={e => { set('labelContent', e.target.value) }}>
            {LABEL_CONTENTS.map(([value, label]) => <Option key={value} value={value}>{label}</Option>)}
          </Dropdown>
        </SettingRow>
        <PaddingSettings value={config.padding?.asMutable ? config.padding.asMutable() : (config.padding ?? DEFAULT_PADDING)}
          onSave={p => { set('padding', p) }} />
        <SettingRow flow='wrap' label='Map text size (road and parcel labels)'>
          <Dropdown label='Map text size' value={config.mapTextSize ?? 'largest'} onChange={e => { set('mapTextSize', e.target.value) }}>
            {MAP_TEXT_SIZES.map(([value, label]) => <Option key={value} value={value}>{label}</Option>)}
          </Dropdown>
        </SettingRow>
      </SettingSection>
    </div>
  )
}

export default Setting
