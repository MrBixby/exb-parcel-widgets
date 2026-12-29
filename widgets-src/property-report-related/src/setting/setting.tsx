import { React } from 'jimu-core'
import type { AllWidgetSettingProps } from 'jimu-for-builder'
import { SettingRow, SettingSection } from 'jimu-ui/advanced/setting-components'
import { Checkbox, Label } from 'jimu-ui'
import { useParcelLayer } from '../../../shared/fields'
import { FieldPick, TextSetting } from '../../../shared/setting-parts'
import BaseSetting from '../../../property-report/src/setting/setting'

const checkRow = { display: 'flex', gap: 6, alignItems: 'center', margin: 0 }

/** The Property Report's settings, plus the related-records table and its fields. */
const Setting = (props: AllWidgetSettingProps<any>): React.ReactElement => {
  const { id, config, onSettingChange } = props
  const { layer } = useParcelLayer(props.useDataSources)
  const set = (key: string, value: unknown): void => { onSettingChange({ id, config: config.set(key, value) }) }
  const setField = (key: string, value: string): void => { onSettingChange({ id, config: config.setIn(['relatedFields', key], value.trim()) }) }
  const rf = config.relatedFields ?? {}
  const values: string[] = config.valueFields?.asMutable ? config.valueFields.asMutable() : (config.valueFields ?? [])
  const solo: string[] = config.soloTypes?.asMutable ? config.soloTypes.asMutable() : (config.soloTypes ?? [])

  return (
    <div className='property-report-related-setting'>
      <BaseSetting {...props} />
      <SettingSection title='Related records'>
        <p style={{ fontSize: 12 }}>A hosted table that pairs records without a parcel of their own (buildings on leased land, certificates, personal property) with the parcel that contains them. Leave the address blank to turn related records off.</p>
        <TextSetting label='Link table address (…/FeatureServer/0)' value={config.relatedTableUrl ?? ''} onSave={v => { set('relatedTableUrl', v.trim()) }} />
        <TextSetting label='Related record number field' value={rf.related ?? 'RELATED_PNUM'} onSave={v => { setField('related', v) }} />
        <TextSetting label='Parent parcel number field' value={rf.parent ?? 'PARENT_PNUM'} onSave={v => { setField('parent', v) }} />
        <TextSetting label='Relationship type field' value={rf.type ?? 'REL_TYPE'} onSave={v => { setField('type', v) }} />
        <TextSetting label='Relationship label field (printed)' value={rf.label ?? 'REL_LABEL'} onSave={v => { setField('label', v) }} />
        <TextSetting label='Types that print only themselves (comma-separated)' value={solo.join(', ')}
          onSave={v => { set('soloTypes', v.split(',').map(s => s.trim()).filter(Boolean)) }} />
        <p style={{ fontSize: 12 }}>Selecting one of these (for example BOLL, a building on leased land) doesn't bring in its parent and the other records on it. Selecting the parent still includes them.</p>
        {layer && <React.Fragment>
          <FieldPick label='Property class (related-records table)' value={config.classField ?? 'prtyclasstext'} fields={layer.fields} onPick={name => { set('classField', name) }} />
          <FieldPick label='First value column' value={values[0] ?? 'sar1_mbor'} fields={layer.fields} onPick={name => { set('valueFields', [name, values[1] ?? 'tax']) }} />
          <FieldPick label='Second value column' value={values[1] ?? 'tax'} fields={layer.fields} onPick={name => { set('valueFields', [values[0] ?? 'sar1_mbor', name]) }} />
          <p style={{ fontSize: 12 }}>Value columns use their labels from Report contents.</p>
        </React.Fragment>}
        <SettingRow><Label check style={checkRow}>
          <Checkbox checked={config.mapStartsOn !== false} onChange={e => { set('mapStartsOn', e.target.checked) }} /> "Include map" starts checked</Label></SettingRow>
      </SettingSection>
    </div>
  )
}

export default Setting
