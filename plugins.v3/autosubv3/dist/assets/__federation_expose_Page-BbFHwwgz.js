import { importShared } from './__federation_fn_import-JrT3xvdd.js';
import { _ as _export_sfc } from './_plugin-vue_export-helper-pcqpp-6-.js';

const {computed: computed$3,ref} = await importShared('vue');


function resolveValue(source) {
  if (typeof source === 'function') return source()
  return source?.value ?? source
}

function unwrapResponse(response) {
  return response?.data?.data || response?.data || response || {}
}

function errorMessage(err, fallback) {
  return err?.response?.data?.detail || err?.message || fallback
}

function canCancelTask(task) {
  return Boolean(task?.active || ['pending', 'in_progress'].includes(task?.status))
}

function canRestartTask(task) {
  return Boolean(task?.video_file && ['completed', 'cancelled', 'failed', 'ignored', 'no_audio'].includes(task?.status))
}

function canDeleteTask(task) {
  return Boolean(task?.task_id && !['in_progress'].includes(task?.status))
}

function useAutoSubTasks({ api, pluginBase, confirmDelete = window.confirm } = {}) {
  const loading = ref(false);
  const operating = ref(false);
  const operation = ref('');
  const sortOrder = ref('desc');
  const statusFilter = ref('all');
  const selectedTaskIds = ref([]);
  const error = ref('');
  const message = ref('');
  const status = ref({});
  const tasks = ref([]);
  const restartDialog = ref(false);
  const restartTargets = ref([]);
  const restartSourcePolicy = ref('reuse');
  const restartSourceOptions = [
    { title: '沿用原任务来源', value: 'reuse' },
    { title: '自动选择', value: 'auto' },
    { title: '本地外挂字幕', value: 'local_external' },
    { title: '视频内嵌字幕', value: 'embedded' },
    { title: '音轨 ASR', value: 'asr' },
  ];

  const sortedTasks = computed$3(() => {
    const items = [...tasks.value];
    items.sort((a, b) => {
      const left = new Date(a.add_time || 0).getTime();
      const right = new Date(b.add_time || 0).getTime();
      return sortOrder.value === 'desc' ? right - left : left - right
    });
    return items
  });

  const visibleTasks = computed$3(() => {
    if (statusFilter.value === 'all') return sortedTasks.value
    return sortedTasks.value.filter(task => task.status === statusFilter.value)
  });

  const visibleTaskIds = computed$3(() => new Set(visibleTasks.value.map(task => task.task_id)));
  const allVisibleSelected = computed$3(() => (
    Boolean(visibleTasks.value.length)
    && visibleTasks.value.every(task => selectedTaskIds.value.includes(task.task_id))
  ));
  const selectedTasks = computed$3(() => {
    const picked = new Set(selectedTaskIds.value);
    return visibleTasks.value.filter(task => picked.has(task.task_id))
  });
  const cancellableSelected = computed$3(() => selectedTasks.value.filter(canCancelTask));
  const restartableSelected = computed$3(() => selectedTasks.value.filter(canRestartTask));
  const deletableSelected = computed$3(() => selectedTasks.value.filter(canDeleteTask));
  const statusChips = computed$3(() => [
    { value: 'all', label: '总数', count: tasks.value.length },
    { value: 'pending', label: '等待', count: status.value.counts?.pending || 0, color: 'info' },
    { value: 'in_progress', label: '处理中', count: status.value.counts?.in_progress || 0, color: 'warning' },
    { value: 'completed', label: '完成', count: status.value.counts?.completed || 0, color: 'success' },
    { value: 'failed', label: '失败', count: status.value.counts?.failed || 0, color: 'error' },
    { value: 'cancelled', label: '已取消', count: status.value.counts?.cancelled || 0 },
  ]);

  function apiClient() {
    return resolveValue(api) || {}
  }

  function basePath() {
    return resolveValue(pluginBase)
  }

  async function loadTasks() {
    loading.value = true;
    error.value = '';
    try {
      const response = await apiClient().get(`${basePath()}/tasks?limit=1000`);
      const data = unwrapResponse(response);
      status.value = data.status || {};
      tasks.value = data.tasks || [];
      selectedTaskIds.value = selectedTaskIds.value.filter(id => tasks.value.some(task => task.task_id === id));
    } catch (err) {
      error.value = errorMessage(err, '读取 AI 字幕任务失败');
    } finally {
      loading.value = false;
    }
  }

  async function cancelTasks(inputTasks) {
    const picked = (inputTasks || []).filter(canCancelTask);
    if (!picked.length || operating.value) return
    operating.value = true;
    operation.value = 'cancel';
    error.value = '';
    message.value = '';
    try {
      const response = await apiClient().post(`${basePath()}/cancel`, {
        task_ids: picked.map(task => task.task_id),
      });
      message.value = response?.message || `已取消 ${picked.length} 个任务`;
      await loadTasks();
    } catch (err) {
      error.value = errorMessage(err, '取消 AI 字幕任务失败');
    } finally {
      operation.value = '';
      operating.value = false;
    }
  }

  async function restartTasks(inputTasks) {
    const picked = (inputTasks || []).filter(canRestartTask);
    if (!picked.length || operating.value) return
    restartTargets.value = picked;
    restartSourcePolicy.value = 'reuse';
    restartDialog.value = true;
  }

  async function confirmRestartTasks() {
    const picked = (restartTargets.value || []).filter(canRestartTask);
    if (!picked.length || operating.value) return
    operating.value = true;
    operation.value = 'restart';
    error.value = '';
    message.value = '';
    try {
      const response = await apiClient().post(`${basePath()}/restart`, {
        task_ids: picked.map(task => task.task_id),
        source_policy: restartSourcePolicy.value,
        overwrite_policy: restartSourcePolicy.value === 'reuse' ? 'backup_replace' : 'new_variant',
      });
      message.value = response?.message || `已重新提交 ${picked.length} 个任务`;
      restartDialog.value = false;
      await loadTasks();
    } catch (err) {
      error.value = errorMessage(err, '重新生成 AI 字幕任务失败');
    } finally {
      operation.value = '';
      operating.value = false;
    }
  }

  async function deleteTasks(inputTasks) {
    const picked = (inputTasks || []).filter(canDeleteTask);
    if (!picked.length || operating.value) return
    const confirmed = confirmDelete(`确定删除 ${picked.length} 个 AI 字幕任务记录吗？`);
    if (!confirmed) return
    operating.value = true;
    operation.value = 'delete';
    error.value = '';
    message.value = '';
    try {
      const response = await apiClient().post(`${basePath()}/delete`, {
        task_ids: picked.map(task => task.task_id),
      });
      message.value = response?.message || `已删除 ${picked.length} 个任务记录`;
      await loadTasks();
    } catch (err) {
      error.value = errorMessage(err, '删除 AI 字幕任务失败');
    } finally {
      operation.value = '';
      operating.value = false;
    }
  }

  function toggleTask(task, checked) {
    const set = new Set(selectedTaskIds.value);
    if (checked) {
      set.add(task.task_id);
    } else {
      set.delete(task.task_id);
    }
    selectedTaskIds.value = Array.from(set);
  }

  function toggleAll() {
    if (allVisibleSelected.value) {
      selectedTaskIds.value = selectedTaskIds.value.filter(id => !visibleTaskIds.value.has(id));
      return
    }
    selectedTaskIds.value = Array.from(new Set([
      ...selectedTaskIds.value,
      ...visibleTasks.value.map(task => task.task_id),
    ]));
  }

  function setStatusFilter(value) {
    statusFilter.value = value;
    const visibleIds = new Set(visibleTasks.value.map(task => task.task_id));
    selectedTaskIds.value = selectedTaskIds.value.filter(id => visibleIds.has(id));
  }

  return {
    loading,
    operating,
    operation,
    sortOrder,
    statusFilter,
    selectedTaskIds,
    error,
    message,
    status,
    tasks,
    restartDialog,
    restartTargets,
    restartSourcePolicy,
    restartSourceOptions,
    sortedTasks,
    visibleTasks,
    allVisibleSelected,
    selectedTasks,
    cancellableSelected,
    restartableSelected,
    deletableSelected,
    statusChips,
    loadTasks,
    cancelTasks,
    restartTasks,
    confirmRestartTasks,
    deleteTasks,
    toggleTask,
    toggleAll,
    canCancelTask,
    canRestartTask,
    canDeleteTask,
    setStatusFilter,
  }
}

const {createTextVNode:_createTextVNode$3,resolveComponent:_resolveComponent$4,withCtx:_withCtx$3,createVNode:_createVNode$3,openBlock:_openBlock$4,createBlock:_createBlock$3} = await importShared('vue');


const {computed: computed$2} = await importShared('vue');



const _sfc_main$4 = {
  __name: 'RestartDialog',
  props: {
  modelValue: {
    type: Boolean,
    default: false,
  },
  restartTargets: {
    type: Array,
    default: () => [],
  },
  restartSourcePolicy: {
    type: String,
    default: 'reuse',
  },
  restartSourceOptions: {
    type: Array,
    default: () => [],
  },
  operation: {
    type: String,
    default: '',
  },
  operating: {
    type: Boolean,
    default: false,
  },
},
  emits: ['update:modelValue', 'update:restartSourcePolicy', 'confirm'],
  setup(__props, { emit: __emit }) {

const props = __props;

const emit = __emit;

const dialog = computed$2({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value),
});

const sourcePolicy = computed$2({
  get: () => props.restartSourcePolicy,
  set: value => emit('update:restartSourcePolicy', value),
});

return (_ctx, _cache) => {
  const _component_VCardTitle = _resolveComponent$4("VCardTitle");
  const _component_VAlert = _resolveComponent$4("VAlert");
  const _component_VSelect = _resolveComponent$4("VSelect");
  const _component_VCardText = _resolveComponent$4("VCardText");
  const _component_VBtn = _resolveComponent$4("VBtn");
  const _component_VCardActions = _resolveComponent$4("VCardActions");
  const _component_VCard = _resolveComponent$4("VCard");
  const _component_VDialog = _resolveComponent$4("VDialog");

  return (_openBlock$4(), _createBlock$3(_component_VDialog, {
    modelValue: dialog.value,
    "onUpdate:modelValue": _cache[3] || (_cache[3] = $event => ((dialog).value = $event)),
    "max-width": "520"
  }, {
    default: _withCtx$3(() => [
      _createVNode$3(_component_VCard, {
        rounded: "lg",
        class: "restart-card"
      }, {
        default: _withCtx$3(() => [
          _createVNode$3(_component_VCardTitle, { class: "restart-title" }, {
            default: _withCtx$3(() => [...(_cache[4] || (_cache[4] = [
              _createTextVNode$3("重新生成 AI 字幕", -1)
            ]))]),
            _: 1
          }),
          _createVNode$3(_component_VCardText, { class: "restart-body" }, {
            default: _withCtx$3(() => [
              _createVNode$3(_component_VAlert, {
                class: "mb-4",
                type: "info",
                variant: "tonal",
                density: "compact",
                text: `将重新提交 ${__props.restartTargets.length} 个任务；默认沿用原任务来源，并使用当前最新模型配置。`
              }, null, 8, ["text"]),
              _createVNode$3(_component_VSelect, {
                "mobile-layout": false,
                modelValue: sourcePolicy.value,
                "onUpdate:modelValue": _cache[0] || (_cache[0] = $event => ((sourcePolicy).value = $event)),
                class: "restart-source",
                items: __props.restartSourceOptions,
                label: "字幕来源",
                hint: "改选来源会写入来源变体后缀，如 .aiasr.srt 或 .aiembedded.srt",
                "persistent-hint": ""
              }, null, 8, ["modelValue", "items"])
            ]),
            _: 1
          }),
          _createVNode$3(_component_VCardActions, { class: "restart-actions" }, {
            default: _withCtx$3(() => [
              _createVNode$3(_component_VBtn, {
                variant: "text",
                onClick: _cache[1] || (_cache[1] = $event => (dialog.value = false))
              }, {
                default: _withCtx$3(() => [...(_cache[5] || (_cache[5] = [
                  _createTextVNode$3("取消", -1)
                ]))]),
                _: 1
              }),
              _createVNode$3(_component_VBtn, {
                color: "primary",
                variant: "tonal",
                loading: __props.operation === 'restart',
                disabled: __props.operating || !__props.restartTargets.length,
                onClick: _cache[2] || (_cache[2] = $event => (emit('confirm')))
              }, {
                default: _withCtx$3(() => [...(_cache[6] || (_cache[6] = [
                  _createTextVNode$3(" 重新生成 ", -1)
                ]))]),
                _: 1
              }, 8, ["loading", "disabled"])
            ]),
            _: 1
          })
        ]),
        _: 1
      })
    ]),
    _: 1
  }, 8, ["modelValue"]))
}
}

};
const RestartDialog = /*#__PURE__*/_export_sfc(_sfc_main$4, [['__scopeId',"data-v-040e9bf0"]]);

const {renderList:_renderList$1,Fragment:_Fragment$1,openBlock:_openBlock$3,createElementBlock:_createElementBlock$3,toDisplayString:_toDisplayString$2,createTextVNode:_createTextVNode$2,resolveComponent:_resolveComponent$3,withCtx:_withCtx$2,createBlock:_createBlock$2} = await importShared('vue');


const _hoisted_1$3 = { class: "summary-strip" };


const _sfc_main$3 = {
  __name: 'TaskStatusFilter',
  props: {
  statusChips: {
    type: Array,
    default: () => [],
  },
  statusFilter: {
    type: String,
    default: 'all',
  },
},
  emits: ['select'],
  setup(__props, { emit: __emit }) {



const emit = __emit;

return (_ctx, _cache) => {
  const _component_VChip = _resolveComponent$3("VChip");

  return (_openBlock$3(), _createElementBlock$3("div", _hoisted_1$3, [
    (_openBlock$3(true), _createElementBlock$3(_Fragment$1, null, _renderList$1(__props.statusChips, (chip) => {
      return (_openBlock$3(), _createBlock$2(_component_VChip, {
        key: chip.value,
        size: "small",
        class: "filter-chip",
        variant: __props.statusFilter === chip.value ? 'flat' : 'tonal',
        color: chip.color || (__props.statusFilter === chip.value ? 'primary' : undefined),
        onClick: $event => (emit('select', chip.value))
      }, {
        default: _withCtx$2(() => [
          _createTextVNode$2(_toDisplayString$2(chip.label) + " " + _toDisplayString$2(chip.count), 1)
        ]),
        _: 2
      }, 1032, ["variant", "color", "onClick"]))
    }), 128))
  ]))
}
}

};
const TaskStatusFilter = /*#__PURE__*/_export_sfc(_sfc_main$3, [['__scopeId',"data-v-95d5eebc"]]);

const {openBlock:_openBlock$2,createElementBlock:_createElementBlock$2,createCommentVNode:_createCommentVNode$1,renderList:_renderList,Fragment:_Fragment,resolveComponent:_resolveComponent$2,createVNode:_createVNode$2,toDisplayString:_toDisplayString$1,normalizeClass:_normalizeClass,createElementVNode:_createElementVNode$2,createTextVNode:_createTextVNode$1,withCtx:_withCtx$1,mergeProps:_mergeProps,createBlock:_createBlock$1} = await importShared('vue');


const _hoisted_1$2 = {
  key: 0,
  class: "empty-state"
};
const _hoisted_2$2 = {
  key: 1,
  class: "empty-state"
};
const _hoisted_3$1 = {
  key: 2,
  class: "empty-state"
};
const _hoisted_4$1 = {
  key: 3,
  class: "task-list"
};
const _hoisted_5$1 = { class: "task-main" };
const _hoisted_6$1 = ["aria-expanded", "onClick"];
const _hoisted_7$1 = { class: "task-title" };
const _hoisted_8 = ["title"];
const _hoisted_9 = {
  key: 0,
  class: "task-path"
};
const _hoisted_10 = { class: "task-meta" };
const _hoisted_11 = { key: 0 };
const _hoisted_12 = { key: 1 };
const _hoisted_13 = { class: "task-time" };
const _hoisted_14 = { class: "task-time" };
const _hoisted_15 = { class: "task-error-text" };
const _hoisted_16 = {
  key: 1,
  class: "task-message"
};
const _hoisted_17 = { class: "task-actions" };

const {reactive} = await importShared('vue');



const _sfc_main$2 = {
  __name: 'TaskTable',
  props: {
  loading: {
    type: Boolean,
    default: false,
  },
  tasks: {
    type: Array,
    default: () => [],
  },
  visibleTasks: {
    type: Array,
    default: () => [],
  },
  selectedTaskIds: {
    type: Array,
    default: () => [],
  },
  operating: {
    type: Boolean,
    default: false,
  },
  canCancelTask: {
    type: Function,
    default: () => false,
  },
  canRestartTask: {
    type: Function,
    default: () => false,
  },
  canDeleteTask: {
    type: Function,
    default: () => false,
  },
},
  emits: ['toggle-task', 'cancel', 'restart', 'delete'],
  setup(__props, { emit: __emit }) {



const emit = __emit;

function statusColor(task) {
  return {
    pending: 'info',
    in_progress: 'warning',
    completed: 'success',
    failed: 'error',
    cancelled: 'default',
    ignored: 'default',
    no_audio: 'default',
  }[task?.status] || 'default'
}

const expanded = reactive(new Set());

function toggleDetails(id) {
  if (expanded.has(id)) expanded.delete(id);
  else expanded.add(id);
}

// 分段只影响省略位置，展开时按原顺序显示完整文件名。
function nameParts(name) {
  const text = String(name || '未知视频');
  const suffix = text.match(/\.[a-z0-9]{1,8}$/i)?.[0] || '';
  const stem = text.slice(0, text.length - suffix.length);
  const episode = stem.match(/S\d{1,3}E\d{1,4}|第\s*\d+\s*[集话話]|\bEP?\d{1,4}(?!\d)/i);
  if (!episode) return { prefix: stem, suffix }
  return {
    prefix: stem.slice(0, episode.index),
    episode: episode[0],
    extra: stem.slice(episode.index + episode[0].length),
    suffix,
  }
}

function sourceText(task) {
  const source = task.resolved_source_label || task.source_policy_label;
  const asset = task.source_asset_name || task.source_subtitle_name;
  return [source, asset].filter(Boolean).join(' · ')
}

return (_ctx, _cache) => {
  const _component_VCheckbox = _resolveComponent$2("VCheckbox");
  const _component_VChip = _resolveComponent$2("VChip");
  const _component_VIcon = _resolveComponent$2("VIcon");
  const _component_VTooltip = _resolveComponent$2("VTooltip");
  const _component_VBtn = _resolveComponent$2("VBtn");

  return (__props.loading && !__props.tasks.length)
    ? (_openBlock$2(), _createElementBlock$2("div", _hoisted_1$2, "正在读取任务..."))
    : (!__props.tasks.length)
      ? (_openBlock$2(), _createElementBlock$2("div", _hoisted_2$2, "暂无 AI 字幕任务"))
      : (!__props.visibleTasks.length)
        ? (_openBlock$2(), _createElementBlock$2("div", _hoisted_3$1, "当前筛选暂无任务"))
        : (_openBlock$2(), _createElementBlock$2("div", _hoisted_4$1, [
            (_openBlock$2(true), _createElementBlock$2(_Fragment, null, _renderList(__props.visibleTasks, (task) => {
              return (_openBlock$2(), _createElementBlock$2("div", {
                key: task.task_id,
                class: _normalizeClass(["task-row", { selected: __props.selectedTaskIds.includes(task.task_id) }])
              }, [
                _createVNode$2(_component_VCheckbox, {
                  class: "task-check",
                  "aria-label": `选择 ${task.video_name || '未知视频'}`,
                  "model-value": __props.selectedTaskIds.includes(task.task_id),
                  density: "compact",
                  "hide-details": "",
                  "onUpdate:modelValue": value => emit('toggle-task', task, value)
                }, null, 8, ["aria-label", "model-value", "onUpdate:modelValue"]),
                _createElementVNode$2("div", _hoisted_5$1, [
                  _createElementVNode$2("button", {
                    type: "button",
                    class: "task-summary",
                    "aria-expanded": expanded.has(task.task_id),
                    onClick: $event => (toggleDetails(task.task_id))
                  }, [
                    _createElementVNode$2("span", _hoisted_7$1, [
                      _createElementVNode$2("strong", {
                        class: "task-name",
                        title: task.video_name
                      }, [
                        (_openBlock$2(true), _createElementBlock$2(_Fragment, null, _renderList(nameParts(task.video_name), (part, key) => {
                          return (_openBlock$2(), _createElementBlock$2(_Fragment, { key: key }, [
                            part
                              ? (_openBlock$2(), _createElementBlock$2("span", {
                                  key: 0,
                                  class: _normalizeClass(`name-${key}`)
                                }, _toDisplayString$1(part), 3))
                              : _createCommentVNode$1("", true)
                          ], 64))
                        }), 128))
                      ], 8, _hoisted_8),
                      _createVNode$2(_component_VChip, {
                        class: "task-status",
                        size: "x-small",
                        variant: "tonal",
                        color: statusColor(task)
                      }, {
                        default: _withCtx$1(() => [
                          _createTextVNode$1(_toDisplayString$1(task.status_label || task.status), 1)
                        ]),
                        _: 2
                      }, 1032, ["color"]),
                      _createVNode$2(_component_VIcon, {
                        class: "task-chevron",
                        size: "18",
                        icon: "mdi-chevron-down"
                      })
                    ]),
                    (task.video_file)
                      ? (_openBlock$2(), _createElementBlock$2("span", _hoisted_9, _toDisplayString$1(task.video_file), 1))
                      : _createCommentVNode$1("", true),
                    _createElementVNode$2("span", _hoisted_10, [
                      _createElementVNode$2("span", null, _toDisplayString$1(task.source_label || task.source), 1),
                      (sourceText(task))
                        ? (_openBlock$2(), _createElementBlock$2("span", _hoisted_11, _toDisplayString$1(sourceText(task)), 1))
                        : _createCommentVNode$1("", true),
                      (task.output_name)
                        ? (_openBlock$2(), _createElementBlock$2("span", _hoisted_12, "输出：" + _toDisplayString$1(task.output_name), 1))
                        : _createCommentVNode$1("", true),
                      _createElementVNode$2("span", _hoisted_13, "添加：" + _toDisplayString$1(task.add_time || '-'), 1),
                      _createElementVNode$2("span", _hoisted_14, "完成：" + _toDisplayString$1(task.complete_time || '-'), 1)
                    ])
                  ], 8, _hoisted_6$1),
                  (task.status === 'failed' && task.message)
                    ? (_openBlock$2(), _createBlock$1(_component_VTooltip, {
                        key: 0,
                        location: "top",
                        "max-width": "min(560px, 90vw)"
                      }, {
                        activator: _withCtx$1(({ props: tooltipProps }) => [
                          _createElementVNode$2("div", _mergeProps({ ref_for: true }, tooltipProps, { class: "task-message task-message-error" }), _toDisplayString$1(task.message), 17)
                        ]),
                        default: _withCtx$1(() => [
                          _createElementVNode$2("span", _hoisted_15, _toDisplayString$1(task.message), 1)
                        ]),
                        _: 2
                      }, 1024))
                    : (task.message)
                      ? (_openBlock$2(), _createElementBlock$2("div", _hoisted_16, _toDisplayString$1(task.message), 1))
                      : _createCommentVNode$1("", true)
                ]),
                _createElementVNode$2("div", _hoisted_17, [
                  _createVNode$2(_component_VBtn, {
                    size: "small",
                    color: "warning",
                    variant: "tonal",
                    disabled: !__props.canCancelTask(task) || __props.operating,
                    onClick: $event => (emit('cancel', task))
                  }, {
                    default: _withCtx$1(() => [...(_cache[0] || (_cache[0] = [
                      _createTextVNode$1(" 取消 ", -1)
                    ]))]),
                    _: 1
                  }, 8, ["disabled", "onClick"]),
                  _createVNode$2(_component_VBtn, {
                    size: "small",
                    "aria-label": "重新生成（重试）",
                    color: "primary",
                    variant: "tonal",
                    disabled: !__props.canRestartTask(task) || __props.operating,
                    onClick: $event => (emit('restart', task))
                  }, {
                    default: _withCtx$1(() => [...(_cache[1] || (_cache[1] = [
                      _createElementVNode$2("span", { class: "action-long" }, "重新生成", -1),
                      _createElementVNode$2("span", { class: "action-short" }, "重试", -1)
                    ]))]),
                    _: 1
                  }, 8, ["disabled", "onClick"]),
                  _createVNode$2(_component_VBtn, {
                    size: "small",
                    color: "error",
                    variant: "tonal",
                    disabled: !__props.canDeleteTask(task) || __props.operating,
                    onClick: $event => (emit('delete', task))
                  }, {
                    default: _withCtx$1(() => [...(_cache[2] || (_cache[2] = [
                      _createTextVNode$1(" 删除 ", -1)
                    ]))]),
                    _: 1
                  }, 8, ["disabled", "onClick"])
                ])
              ], 2))
            }), 128))
          ]))
}
}

};
const TaskTable = /*#__PURE__*/_export_sfc(_sfc_main$2, [['__scopeId',"data-v-80a9c4ca"]]);

const {createElementVNode:_createElementVNode$1,toDisplayString:_toDisplayString,resolveComponent:_resolveComponent$1,createVNode:_createVNode$1,createTextVNode:_createTextVNode,withCtx:_withCtx,openBlock:_openBlock$1,createElementBlock:_createElementBlock$1} = await importShared('vue');


const _hoisted_1$1 = { class: "autosub-toolbar" };
const _hoisted_2$1 = { class: "toolbar-heading" };
const _hoisted_3 = { class: "toolbar-subtitle" };
const _hoisted_4 = { class: "toolbar-controls" };
const _hoisted_5 = { class: "toolbar-selection" };
const _hoisted_6 = {
  class: "toolbar-batch",
  role: "group",
  "aria-label": "批量操作"
};
const _hoisted_7 = { class: "toolbar-utilities" };

const {computed: computed$1} = await importShared('vue');



const _sfc_main$1 = {
  __name: 'TaskToolbar',
  props: {
  status: {
    type: Object,
    default: () => ({}),
  },
  sortOrder: {
    type: String,
    default: 'desc',
  },
  visibleTasks: {
    type: Array,
    default: () => [],
  },
  allVisibleSelected: {
    type: Boolean,
    default: false,
  },
  cancellableSelected: {
    type: Array,
    default: () => [],
  },
  restartableSelected: {
    type: Array,
    default: () => [],
  },
  deletableSelected: {
    type: Array,
    default: () => [],
  },
  operating: {
    type: Boolean,
    default: false,
  },
  operation: {
    type: String,
    default: '',
  },
  loading: {
    type: Boolean,
    default: false,
  },
},
  emits: [
  'update:sortOrder',
  'toggle-all',
  'cancel-selected',
  'restart-selected',
  'delete-selected',
  'refresh',
  'close',
],
  setup(__props, { emit: __emit }) {

const props = __props;

const emit = __emit;

const sortLabel = computed$1(() => props.sortOrder === 'desc' ? '最新在前，切换为最早在前' : '最早在前，切换为最新在前');
const selectLabel = computed$1(() => props.allVisibleSelected ? '取消全选' : '全选');

function toggleSortOrder() {
  emit('update:sortOrder', props.sortOrder === 'desc' ? 'asc' : 'desc');
}

return (_ctx, _cache) => {
  const _component_VBtn = _resolveComponent$1("VBtn");
  const _component_VIcon = _resolveComponent$1("VIcon");

  return (_openBlock$1(), _createElementBlock$1("header", _hoisted_1$1, [
    _createElementVNode$1("div", _hoisted_2$1, [
      _cache[6] || (_cache[6] = _createElementVNode$1("div", { class: "toolbar-title" }, "AI字幕生成(联动版)", -1)),
      _createElementVNode$1("div", _hoisted_3, _toDisplayString(__props.status.message || '查看任务数据'), 1)
    ]),
    _createElementVNode$1("div", _hoisted_4, [
      _createElementVNode$1("div", _hoisted_5, [
        _createVNode$1(_component_VBtn, {
          variant: "tonal",
          icon: __props.sortOrder === 'desc' ? 'mdi-sort-clock-descending' : 'mdi-sort-clock-ascending',
          "aria-label": sortLabel.value,
          title: sortLabel.value,
          onClick: toggleSortOrder
        }, null, 8, ["icon", "aria-label", "title"]),
        _createVNode$1(_component_VBtn, {
          variant: "tonal",
          icon: __props.allVisibleSelected ? 'mdi-checkbox-multiple-marked-outline' : 'mdi-checkbox-multiple-blank-outline',
          "aria-label": selectLabel.value,
          title: selectLabel.value,
          "aria-pressed": __props.allVisibleSelected,
          disabled: !__props.visibleTasks.length,
          onClick: _cache[0] || (_cache[0] = $event => (emit('toggle-all')))
        }, null, 8, ["icon", "aria-label", "title", "aria-pressed", "disabled"])
      ]),
      _createElementVNode$1("div", _hoisted_6, [
        _createVNode$1(_component_VBtn, {
          "aria-label": "批量取消",
          color: "warning",
          variant: "tonal",
          disabled: !__props.cancellableSelected.length || __props.operating,
          loading: __props.operation === 'cancel',
          onClick: _cache[1] || (_cache[1] = $event => (emit('cancel-selected')))
        }, {
          default: _withCtx(() => [
            _createVNode$1(_component_VIcon, {
              class: "toolbar-icon",
              start: "",
              icon: "mdi-cancel"
            }),
            _cache[7] || (_cache[7] = _createElementVNode$1("span", { class: "toolbar-long" }, "批量", -1)),
            _cache[8] || (_cache[8] = _createTextVNode("取消 ", -1))
          ]),
          _: 1
        }, 8, ["disabled", "loading"]),
        _createVNode$1(_component_VBtn, {
          color: "primary",
          variant: "tonal",
          "aria-label": "批量重新生成（批量重试）",
          disabled: !__props.restartableSelected.length || __props.operating,
          loading: __props.operation === 'restart',
          onClick: _cache[2] || (_cache[2] = $event => (emit('restart-selected')))
        }, {
          default: _withCtx(() => [
            _createVNode$1(_component_VIcon, {
              class: "toolbar-icon",
              start: "",
              icon: "mdi-restart"
            }),
            _cache[9] || (_cache[9] = _createElementVNode$1("span", { class: "toolbar-long" }, "批量重新生成", -1)),
            _cache[10] || (_cache[10] = _createElementVNode$1("span", { class: "toolbar-short" }, "重试", -1))
          ]),
          _: 1
        }, 8, ["disabled", "loading"]),
        _createVNode$1(_component_VBtn, {
          "aria-label": "批量删除",
          color: "error",
          variant: "tonal",
          disabled: !__props.deletableSelected.length || __props.operating,
          loading: __props.operation === 'delete',
          onClick: _cache[3] || (_cache[3] = $event => (emit('delete-selected')))
        }, {
          default: _withCtx(() => [
            _createVNode$1(_component_VIcon, {
              class: "toolbar-icon",
              start: "",
              icon: "mdi-delete-outline"
            }),
            _cache[11] || (_cache[11] = _createElementVNode$1("span", { class: "toolbar-long" }, "批量", -1)),
            _cache[12] || (_cache[12] = _createTextVNode("删除 ", -1))
          ]),
          _: 1
        }, 8, ["disabled", "loading"])
      ])
    ]),
    _createElementVNode$1("div", _hoisted_7, [
      _createVNode$1(_component_VBtn, {
        icon: "mdi-refresh",
        "aria-label": "刷新",
        variant: "text",
        loading: __props.loading,
        onClick: _cache[4] || (_cache[4] = $event => (emit('refresh')))
      }, null, 8, ["loading"]),
      _createVNode$1(_component_VBtn, {
        icon: "mdi-close",
        "aria-label": "关闭",
        variant: "text",
        onClick: _cache[5] || (_cache[5] = $event => (emit('close')))
      })
    ])
  ]))
}
}

};
const TaskToolbar = /*#__PURE__*/_export_sfc(_sfc_main$1, [['__scopeId',"data-v-9949290e"]]);

const {unref:_unref,isRef:_isRef,createVNode:_createVNode,resolveComponent:_resolveComponent,openBlock:_openBlock,createBlock:_createBlock,createCommentVNode:_createCommentVNode,createElementVNode:_createElementVNode,createElementBlock:_createElementBlock} = await importShared('vue');


const _hoisted_1 = { class: "autosub-page" };
const _hoisted_2 = { class: "autosub-content" };

const {computed,inject,onMounted,watch} = await importShared('vue');


const _sfc_main = {
  __name: 'Page',
  props: {
  api: {
    type: Object,
    default: () => ({}),
  },
  pluginId: {
    type: String,
    default: 'AutoSubv3',
  },
},
  emits: ['close'],
  setup(__props, { emit: __emit }) {

const props = __props;

const emit = __emit;
const pluginBase = computed(() => `plugin/${props.pluginId || 'AutoSubv3'}`);

const {
  loading,
  operating,
  operation,
  sortOrder,
  statusFilter,
  selectedTaskIds,
  error,
  message,
  status,
  tasks,
  restartDialog,
  restartTargets,
  restartSourcePolicy,
  restartSourceOptions,
  visibleTasks,
  allVisibleSelected,
  cancellableSelected,
  restartableSelected,
  deletableSelected,
  statusChips,
  loadTasks,
  cancelTasks,
  restartTasks,
  confirmRestartTasks,
  deleteTasks,
  toggleTask,
  toggleAll,
  canCancelTask,
  canRestartTask,
  canDeleteTask,
  setStatusFilter,
} = useAutoSubTasks({
  api: () => props.api,
  pluginBase,
});

const toast = inject('moviepilot:toast', null);
watch(message, text => {
  if (text) toast?.success(text);
});

onMounted(loadTasks);

return (_ctx, _cache) => {
  const _component_VDivider = _resolveComponent("VDivider");
  const _component_VAlert = _resolveComponent("VAlert");

  return (_openBlock(), _createElementBlock("div", _hoisted_1, [
    _createVNode(TaskToolbar, {
      "sort-order": _unref(sortOrder),
      "onUpdate:sortOrder": _cache[0] || (_cache[0] = $event => (_isRef(sortOrder) ? (sortOrder).value = $event : null)),
      status: _unref(status),
      "visible-tasks": _unref(visibleTasks),
      "all-visible-selected": _unref(allVisibleSelected),
      "cancellable-selected": _unref(cancellableSelected),
      "restartable-selected": _unref(restartableSelected),
      "deletable-selected": _unref(deletableSelected),
      operating: _unref(operating),
      operation: _unref(operation),
      loading: _unref(loading),
      onToggleAll: _unref(toggleAll),
      onCancelSelected: _cache[1] || (_cache[1] = $event => (_unref(cancelTasks)(_unref(cancellableSelected)))),
      onRestartSelected: _cache[2] || (_cache[2] = $event => (_unref(restartTasks)(_unref(restartableSelected)))),
      onDeleteSelected: _cache[3] || (_cache[3] = $event => (_unref(deleteTasks)(_unref(deletableSelected)))),
      onRefresh: _unref(loadTasks),
      onClose: _cache[4] || (_cache[4] = $event => (emit('close')))
    }, null, 8, ["sort-order", "status", "visible-tasks", "all-visible-selected", "cancellable-selected", "restartable-selected", "deletable-selected", "operating", "operation", "loading", "onToggleAll", "onRefresh"]),
    _createVNode(_component_VDivider),
    _createElementVNode("main", _hoisted_2, [
      (_unref(error))
        ? (_openBlock(), _createBlock(_component_VAlert, {
            key: 0,
            class: "mb-4 text-break",
            density: "compact",
            type: "error",
            variant: "tonal",
            text: _unref(error)
          }, null, 8, ["text"]))
        : (_unref(message) && !_unref(toast))
          ? (_openBlock(), _createBlock(_component_VAlert, {
              key: 1,
              class: "mb-4 text-break",
              density: "compact",
              type: "success",
              variant: "tonal",
              text: _unref(message)
            }, null, 8, ["text"]))
          : _createCommentVNode("", true),
      _createVNode(TaskStatusFilter, {
        "status-chips": _unref(statusChips),
        "status-filter": _unref(statusFilter),
        onSelect: _unref(setStatusFilter)
      }, null, 8, ["status-chips", "status-filter", "onSelect"]),
      _createVNode(TaskTable, {
        loading: _unref(loading),
        tasks: _unref(tasks),
        "visible-tasks": _unref(visibleTasks),
        "selected-task-ids": _unref(selectedTaskIds),
        operating: _unref(operating),
        "can-cancel-task": _unref(canCancelTask),
        "can-restart-task": _unref(canRestartTask),
        "can-delete-task": _unref(canDeleteTask),
        onToggleTask: _unref(toggleTask),
        onCancel: _cache[5] || (_cache[5] = task => _unref(cancelTasks)([task])),
        onRestart: _cache[6] || (_cache[6] = task => _unref(restartTasks)([task])),
        onDelete: _cache[7] || (_cache[7] = task => _unref(deleteTasks)([task]))
      }, null, 8, ["loading", "tasks", "visible-tasks", "selected-task-ids", "operating", "can-cancel-task", "can-restart-task", "can-delete-task", "onToggleTask"])
    ]),
    _createVNode(RestartDialog, {
      modelValue: _unref(restartDialog),
      "onUpdate:modelValue": _cache[8] || (_cache[8] = $event => (_isRef(restartDialog) ? (restartDialog).value = $event : null)),
      "restart-source-policy": _unref(restartSourcePolicy),
      "onUpdate:restartSourcePolicy": _cache[9] || (_cache[9] = $event => (_isRef(restartSourcePolicy) ? (restartSourcePolicy).value = $event : null)),
      "restart-targets": _unref(restartTargets),
      "restart-source-options": _unref(restartSourceOptions),
      operation: _unref(operation),
      operating: _unref(operating),
      onConfirm: _unref(confirmRestartTasks)
    }, null, 8, ["modelValue", "restart-source-policy", "restart-targets", "restart-source-options", "operation", "operating", "onConfirm"])
  ]))
}
}

};
const Page = /*#__PURE__*/_export_sfc(_sfc_main, [['__scopeId',"data-v-585266af"]]);

export { Page as default };
