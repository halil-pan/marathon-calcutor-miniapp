<template>
  <view class="wrapper">
    <text class="title">Marathon Pace Calculator</text>
    <view class="calculator">
      <view class="input-group">
        <text class="label">距离</text>
        <picker mode="selector" :range="distanceOptions" range-key="label" :value="defaultDistanceIndex" @change="onDistanceChange" :selected="defaultDistanceIndex">
          <view class="picker">{{ selectedDistance.label || '请选择距离' }}</view>
        </picker>
        <input v-if="selectedDistance.value === 'custom'" class="input" type="number" v-model="customDistance" placeholder="输入自定义距离(公里)" />
      </view>
      <view class="input-group">
        <text class="label">目标时间</text>
        <picker mode="multiSelector" :range="timeRanges" @change="onTimeChange" :value="timeValue" :selected="timeValue">
          <view class="picker">{{ targetTime || '请选择时间(HH:MM:SS)' }}</view>
        </picker>
      </view>
      <view class="input-group">
        <text class="label">开始时间</text>
        <picker mode="multiSelector" :range="timeRanges" @change="onStartTimeChange">
          <view class="picker">{{ startTime || '请选择开始时间(HH:MM:SS)' }}</view>
        </picker>
      </view>
      
      <PaceResult :pace="pace" :formatTimeToHHMMSS="formatTimeToHHMMSS" />
      <PaceList :paceList="paceList" />
    </view>
  </view>
</template>

<script setup>
import { useEnv, useNavigationBar, useModal, useToast } from "taro-hooks";
import { ref } from 'vue';
import PaceResult from '../../components/PaceResult.vue';
import PaceList from '../../components/PaceList.vue';

const distanceOptions = ref([
  { label: '5公里', value: 5 },
  { label: '10公里', value: 10 },
  { label: '半马(21.0975公里)', value: 21.0975 },
  { label: '全马(42.195公里)', value: 42.195 },
  { label: '自定义', value: 'custom' }
]);

const timeRanges = ref([
  Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0')),
  Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0')),
  Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0'))
]);
const defaultDistanceIndex = ref(3);
const selectedDistance = ref(distanceOptions.value[3]);
const customDistance = ref('');
const distance = ref(selectedDistance.value.value);
const targetTime = ref('');
const startTime = ref('08:00:00');
const pace = ref(6);
const paceList = ref([]);
const timeValue = ref([0, 0, 0]);

const calculateDefaultTargetTime = (distance, pacePerKm) => {
  const totalMinutes = pacePerKm * distance;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.floor(totalMinutes % 60);
  const seconds = Math.floor((totalMinutes * 60) % 60);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

targetTime.value = calculateDefaultTargetTime(distance.value, pace.value);


const formatTimeToHHMMSS = (totalMinutes) => {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.floor(totalMinutes % 60);
  const seconds = Math.floor((totalMinutes * 60) % 60);
  
  if (hours === 0) {
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

const onTimeChange = (e) => {
  const [hour, minute, second] = e.detail.value;
  timeValue.value = [hour, minute, second];
  targetTime.value = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}:${second.toString().padStart(2, '0')}`;
  calculatePace();
};

const onStartTimeChange = (e) => {
  const [hour, minute, second] = e.detail.value;
  startTime.value = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}:${second.toString().padStart(2, '0')}`;
  calculatePace();
};

const onDistanceChange = (e) => {
  const index = e.detail.value;
  defaultDistanceIndex.value = index;
  selectedDistance.value = distanceOptions.value[index];
  if (selectedDistance.value.value !== 'custom') {
    distance.value = selectedDistance.value.value;
    const newTime = calculateDefaultTargetTime(distance.value, pace.value);
    targetTime.value = newTime;
    const [hours, minutes, seconds] = newTime.split(':').map(Number);
    timeValue.value = [hours, minutes, seconds];
  }
  calculatePace();
};

const calculatePace = () => {
  if (!selectedDistance.value) return;
  if (selectedDistance.value.value === 'custom') {
    distance.value = customDistance.value;
  }
  
  if (!selectedDistance.value.value && !customDistance.value) {
    useToast().show({
      title: '请填写距离信息',
      icon: 'none'
    });
    return;
  }
  
  if (!targetTime.value) {
    useToast().show({
      title: '请填写目标时间',
      icon: 'none'
    });
    return;
  }
  
  const [hours, minutes, seconds] = targetTime.value.split(':').map(Number);
  const totalMinutes = hours * 60 + minutes + seconds/60;
  pace.value = totalMinutes / distance.value;
        
  // 计算每公里累计用时
  paceList.value = [];
  const pacePerKm = totalMinutes / distance.value;
  for (let i = 1; i <= Math.ceil(distance.value); i += 1) {
    const km = i <= distance.value ? i : distance.value;
    const accumulatedTime = pacePerKm * km;
    const timeObj = { 
      km,
      time: formatTimeToHHMMSS(accumulatedTime) 
    };
    if (startTime.value) {
      const [hours, minutes, seconds] = startTime.value.split(':').map(Number);
      const startTotalMinutes = hours * 60 + minutes + seconds/60;
      const finishTotalMinutes = startTotalMinutes + accumulatedTime;
      timeObj.finishTime = formatTimeToHHMMSS(finishTotalMinutes);
    }
    paceList.value.push(timeObj);
  }
};

// 初始化时计算一次配速
calculatePace();
</script>

<style>
.wrapper {
  background-color: #050505;
  min-height: 100vh;
  padding: 20px;
  color: #fff;
}
.title {
  font-size: 32px;
  font-weight: bold;
  text-align: center;
  margin-bottom: 30px;
  color: #ed602b;
  text-shadow: 0 2px 4px rgba(237, 96, 43, 0.5);
  background: linear-gradient(to right, #ed602b, #ff8c00);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}
.calculator {
  margin-top: 30px;
  padding: 20px;
  background-color: rgba(255,255,255,0.1);
  border-radius: 8px;
}
.input-group {
  margin-bottom: 30px;
}
.label {
  display: block;
  margin-bottom: 8px;
  font-size: 24px;
}
.input {
  width: 100%;
  padding: 12px;
  border: 1px solid #444;
  border-radius: 6px;
  background-color: #111;
  color: #fff;
}
.picker {
  padding: 12px;
  border: 1px solid #444;
  border-radius: 6px;
  background-color: #111;
  color: #fff;
}
.btn {
  background-color: #ed602b;
  color: white;
  padding: 14px;
  border-radius: 6px;
  text-align: center;
  font-size: 18px;
  margin-top: 20px;
  margin-bottom: 30px;
}
.result {
  margin-top: 20px;
  padding: 15px;
  background-color: rgba(237,96,43,0.1);
  border-radius: 6px;
  border: 1px solid rgba(237,96,43,0.3);
}
.value {
  font-weight: bold;
  font-size: 24px;
  color: #ed602b;
  font-family: monospace;
}

.pace-list {
  margin-top: 20px;
}

.list-container {
  margin-top: 10px;
  border: 1px solid rgba(237,96,43,0.3);
  border-radius: 6px;
  padding: 10px;
}

.list-header {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid rgba(255,255,255,0.3);
  margin-bottom: 8px;
  font-weight: bold;
}

.km-header, .time-header, .finish-header {
  color: #ed602b;
}

.list-item {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid rgba(255,255,255,0.1);
}

.list-item:last-child {
  border-bottom: none;
}

.km {
  color: #fff;
  font-family: monospace;
}

.time {
  color: #ed602b;
  font-weight: bold;
  font-family: monospace;
}

.finish {
  color: #ed602b;
  font-family: monospace;
}
</style>